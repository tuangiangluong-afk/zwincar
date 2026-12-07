import { NextResponse } from "next/server";
import { getAdminFromToken, extractAdminToken } from "@/lib/admin-auth";
import { getBookingStore } from "@/lib/booking-store";
import { getVendorEmailsForHub } from "@/lib/vendor-store";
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

    let customEmail: string | undefined;
    try {
        const body = await request.json();
        if (typeof body?.vendorEmail === "string" && body.vendorEmail.includes("@")) {
            customEmail = body.vendorEmail.trim();
        }
    } catch {
        // body optionnel
    }

    const vendorEmails = customEmail ? [customEmail] : getVendorEmailsForHub(record.rental.pickupHub);
    if (vendorEmails.length === 0) {
        return jsonError(`Aucun email de loueur actif configuré pour le hub "${record.rental.pickupHub}"`, 400);
    }

    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
        return jsonError("RESEND_API_KEY non configurée sur le serveur", 500);
    }

    const fromEmail = process.env.RESEND_FROM_EMAIL || "ZwinCar <hello@zwincar.com>";
    const subject = `[ZwinCar] Réservation Confirmée ${record.ref} • ${record.rental.vehicleName}`;
    const text = [
        `Bonjour,`,
        ``,
        `Merci de bloquer la réservation suivante sur votre planning :`,
        ``,
        `• Référence : ${record.ref}`,
        `• Client : ${record.client.fullName} (${record.client.phone || "Tél non renseigné"} / ${record.client.email})`,
        `• N° de vol : ${record.client.flightNumber || "À confirmer"}`,
        `• Véhicule : ${record.rental.vehicleName}`,
        `• Dates : Du ${record.rental.pickupDate} (${record.rental.pickupTime}) au ${record.rental.returnDate} (${record.rental.returnTime}) — ${record.rental.days} jours`,
        `• Lieu : ${record.rental.hubName} (${record.rental.airportCode}) — ${record.rental.meetingPointDetail}`,
        `• À encaisser sur place : ${record.quote.balanceMad} MAD (~${record.quote.balanceEur} €)`,
        `• Caution : ${record.quote.hasZeroDeposit ? "0 € (Franchise Zéro — aucune empreinte bancaire)" : "300 € (formule standard)"}`,
        ``,
        `Merci de nous confirmer le blocage par retour d'e-mail.`,
        ``,
        `L'équipe ZwinCar – hello@zwincar.com`,
    ].join("\n");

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
            text,
        }),
    });

    const data = await res.json();
    if (!res.ok) {
        return jsonError(data?.message || "Erreur lors de l'envoi Resend", 502);
    }

    const now = new Date().toISOString();
    const updated = {
        ...record,
        updatedAt: now,
        events: [
            ...record.events,
            {
                at: now,
                type: "vendor_notified",
                actor: "system" as const,
                note: `[Admin] Envoyé à ${vendorEmails.join(", ")}`,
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
        sentTo: vendorEmails,
        resendId: data?.id,
    });
}
