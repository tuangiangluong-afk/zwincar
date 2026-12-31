import { NextResponse } from "next/server";
import { getAdminFromToken, extractAdminToken } from "@/lib/admin-auth";
import { getBookingStore } from "@/lib/booking-store";
import { getVendorEmailsForHub } from "@/lib/vendor-store";
import { listPartners } from "@/lib/partner-store";
import { buildPartnerDispatchMessage, buildPartnerWhatsAppUrl } from "@/lib/vendor-dispatch";
import { sendWhatsAppDirectText } from "@/lib/whatsapp";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
    request: Request,
    context: { params: Promise<{ ref: string }> }
) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:notify-vendor:${ip}`, 30, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const token = extractAdminToken(request);
    if (!token) return jsonError("Authentification requise", 401);

    const admin = getAdminFromToken(token);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    const { ref } = await context.params;
    const store = getBookingStore();
    const record = await store.get(ref.toUpperCase());
    if (!record) return jsonError("Réservation introuvable", 404);

    let body: {
        agencyId?: string;
        vendorEmail?: string;
        lang?: "fr" | "ar";
        channel?: "email" | "whatsapp" | "both";
        customBalanceMad?: number;
    } = {};
    try {
        body = (await request.json()) ?? {};
    } catch {
        // body optionnel
    }

    const partners = await listPartners({ includeTestSeeds: true });
    const agencies = partners.map((p) => ({
        id: p.id,
        agencyName: p.name,
        cityHub: p.citySlug,
        preferredLang: p.preferredLang,
        managerName: p.managerName,
        managerPhone: p.whatsappPhone,
        dispatchPhone247: p.whatsappPhone,
        managerEmail: p.email || "",
    }));
    const agency = body.agencyId ? agencies.find((a) => a.id === body.agencyId) : undefined;
    const lang: "fr" | "ar" = body.lang === "ar" || body.lang === "fr"
        ? body.lang
        : agency?.preferredLang === "ar"
            ? "ar"
            : "fr";
    const channel = body.channel || "both";
    const balanceMad =
        typeof body.customBalanceMad === "number" && Number.isFinite(body.customBalanceMad) && body.customBalanceMad >= 0
            ? Math.round(body.customBalanceMad)
            : record.quote.balanceMad;
    const balanceEur = Math.round(balanceMad / 11);

    const targetPhone = agency?.dispatchPhone247 || agency?.managerPhone || "";
    const realAgencyEmail =
        agency?.managerEmail && agency.managerEmail.includes("@") && !agency.managerEmail.endsWith(".local")
            ? agency.managerEmail
            : undefined;
    const vendorEmails =
        typeof body.vendorEmail === "string" && body.vendorEmail.includes("@")
            ? [body.vendorEmail.trim()]
            : realAgencyEmail
                ? [realAgencyEmail]
                : agency
                    ? []
                    : getVendorEmailsForHub(record.rental.pickupHub);

    const message = buildPartnerDispatchMessage(
        {
            ref: record.ref,
            clientName: record.client.fullName,
            clientPhone: record.client.phone || "",
            clientEmail: record.client.email,
            flightNumber: record.client.flightNumber || null,
            vehicleName: record.rental.vehicleName,
            hubName: record.rental.hubName,
            airportCode: record.rental.airportCode,
            meetingPointDetail: record.rental.meetingPointDetail,
            pickupDate: record.rental.pickupDate,
            pickupTime: record.rental.pickupTime,
            returnDate: record.rental.returnDate,
            returnTime: record.rental.returnTime,
            days: record.rental.days,
            balanceMad,
            balanceEur,
            hasZeroDeposit: record.quote.hasZeroDeposit,
            depositEur: record.quote.depositEur,
        },
        lang,
        agency?.managerName || agency?.agencyName
    );

    const whatsappUrl = targetPhone ? buildPartnerWhatsAppUrl(targetPhone, message) : null;

    let emailSent = false;
    let resendId: string | undefined;
    let emailError: string | undefined;

    if ((channel === "email" || channel === "both") && vendorEmails.length > 0) {
        const resendKey = process.env.RESEND_API_KEY;
        if (resendKey) {
            const fromEmail = process.env.RESEND_FROM_EMAIL || "ZwinCar <hello@zwincar.com>";
            const subject =
                lang === "ar"
                    ? `[ZwinCar] حجز مؤكد ${record.ref} • ${record.rental.vehicleName}`
                    : `[ZwinCar] Réservation Confirmée ${record.ref} • ${record.rental.vehicleName}`;
            const res = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${resendKey}`,
                },
                body: JSON.stringify({
                    from: fromEmail,
                    reply_to: "hello@zwincar.com",
                    to: vendorEmails,
                    bcc: ["hello@zwincar.com"],
                    subject,
                    text: message,
                }),
            });
            const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
            if (res.ok) {
                emailSent = true;
                resendId = data?.id;
            } else {
                emailError = data?.message || "Erreur Resend";
            }
        } else {
            emailError = "RESEND_API_KEY non configurée";
        }
    }

    let whatsappSent = false;
    let whatsappError: string | undefined;
    if ((channel === "whatsapp" || channel === "both") && targetPhone) {
        const wa = await sendWhatsAppDirectText({ toPhone: targetPhone, message });
        whatsappSent = Boolean(wa.success && !wa.simulated);
        if (!wa.success) whatsappError = wa.error;
    }

    const now = new Date().toISOString();
    const sameVendor = Boolean(agency && record.assignedVendor?.id === agency.id);
    const assignedVendor = agency
        ? {
              id: agency.id,
              name: agency.agencyName,
              phone: targetPhone,
              email: realAgencyEmail,
              lang,
              balanceMad,
              netCostMad: sameVendor ? record.assignedVendor?.netCostMad : undefined,
              pisteAllowed: sameVendor ? record.assignedVendor?.pisteAllowed : undefined,
              assignedAt: sameVendor && record.assignedVendor?.assignedAt ? record.assignedVendor.assignedAt : now,
          }
        : record.assignedVendor;

    const noteParts = [
        agency ? agency.agencyName : vendorEmails.join(", "),
        lang.toUpperCase(),
        emailSent ? "Email OK" : null,
        whatsappSent ? "WA OK" : null,
    ].filter(Boolean);

    const updated = {
        ...record,
        assignedVendor,
        updatedAt: now,
        events: [
            ...record.events,
            {
                at: now,
                type: "vendor_notified",
                actor: "system" as const,
                note: `[Admin] ${noteParts.join(" · ")}`,
            },
        ],
    };

    try {
        await store.save(updated, record.version);
    } catch {
        // non-bloquant si conflit de version concurrent
    }

    return NextResponse.json({
        success: true,
        assignedVendor,
        sentTo: vendorEmails,
        emailSent,
        emailError,
        resendId,
        whatsappSent,
        whatsappError,
        message,
        whatsappUrl,
    });
}
