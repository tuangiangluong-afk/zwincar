import { NextResponse } from "next/server";
import { extractAdminToken, getAdminFromToken, isSuperAdmin } from "@/lib/admin-auth";
import { getBookingStore } from "@/lib/booking-store";
import { sendWhatsAppDirectText } from "@/lib/whatsapp";
import { recordWhatsAppMessagePersistent } from "@/lib/whatsapp-chat-store";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function requireAdmin(request: Request) {
    const token = extractAdminToken(request);
    if (!token) return null;
    return getAdminFromToken(token);
}

export async function POST(request: Request, context: { params: Promise<{ ref: string }> }) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:stripe-link:${ip}`, 20, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);
    if (!isSuperAdmin(admin)) return jsonError("Génération de lien Stripe réservée au Super Admin", 403);

    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey) return jsonError("STRIPE_SECRET_KEY non configurée", 500);

    const { ref } = await context.params;
    const store = getBookingStore();
    const current = await store.get(ref.toUpperCase());
    if (!current) return jsonError("Réservation introuvable", 404);

    let body: { amountEur?: number; sendEmail?: boolean; sendWhatsApp?: boolean } = {};
    try {
        body = (await request.json()) ?? {};
    } catch {
        // optionnel
    }

    const amountEur =
        typeof body.amountEur === "number" && Number.isFinite(body.amountEur) && body.amountEur >= 5
            ? Math.round(body.amountEur)
            : Math.max(5, current.quote.acompteEur || Math.round(current.quote.totalEur * 0.2));

    const params = new URLSearchParams({
        mode: "payment",
        "line_items[0][price_data][currency]": "eur",
        "line_items[0][price_data][unit_amount]": String(amountEur * 100),
        "line_items[0][price_data][product_data][name]": `Acompte ZwinCar — ${current.ref} · ${current.rental.vehicleName}`,
        "line_items[0][price_data][product_data][description]": `${current.rental.hubName} (${current.rental.pickupDate} → ${current.rental.returnDate})`,
        "line_items[0][quantity]": "1",
        success_url: `https://zwincar.com/booking/${current.ref}?paid=1&token=${current.accessToken}`,
        cancel_url: `https://zwincar.com/booking/${current.ref}?token=${current.accessToken}`,
        "metadata[booking_ref]": current.ref,
    });
    if (current.client.email && current.client.email.includes("@")) {
        params.set("customer_email", current.client.email);
    }

    const sRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${stripeKey}`,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
    });
    const sData = (await sRes.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!sRes.ok || !sData.url) {
        return jsonError(sData.error?.message || "Erreur création session Stripe", 502);
    }

    let emailSent = false;
    let whatsappSent = false;

    if (body.sendEmail && current.client.email?.includes("@") && process.env.RESEND_API_KEY) {
        const isEn = current.locale === "en";
        const subject = isEn
            ? `Your ZwinCar deposit link (€${amountEur}) — ${current.ref}`
            : `Votre lien d'acompte ZwinCar (${amountEur} €) — ${current.ref}`;
        const text = isEn
            ? `Hi ${current.client.fullName},\n\nHere is your secure €${amountEur} Stripe deposit link for booking ${current.ref} (${current.rental.vehicleName}, ${current.rental.pickupDate} → ${current.rental.returnDate}):\n${sData.url}\n\nBest regards,\nThe ZwinCar Team`
            : `Bonjour ${current.client.fullName},\n\nVoici votre lien sécurisé Stripe d'acompte de ${amountEur} € pour le dossier ${current.ref} (${current.rental.vehicleName}, ${current.rental.pickupDate} → ${current.rental.returnDate}) :\n${sData.url}\n\nCordialement,\nL'équipe ZwinCar`;
        const eRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            },
            body: JSON.stringify({
                from: "ZwinCar <hello@zwincar.com>",
                to: [current.client.email],
                bcc: ["hello@zwincar.com"],
                reply_to: "hello@zwincar.com",
                subject,
                text,
            }),
        });
        emailSent = eRes.ok;
    }

    if (body.sendWhatsApp && current.client.phone) {
        const isEn = current.locale === "en";
        const msg = isEn
            ? `Hi ${current.client.fullName}, here is your secure €${amountEur} Stripe deposit link for booking ${current.ref}:\n${sData.url}`
            : `Bonjour ${current.client.fullName}, voici votre lien sécurisé Stripe d'acompte de ${amountEur} € pour le dossier ${current.ref} :\n${sData.url}`;
        const wa = await sendWhatsAppDirectText({ toPhone: current.client.phone, message: msg });
        whatsappSent = Boolean(wa.success && !wa.simulated);
        if (whatsappSent) {
            await recordWhatsAppMessagePersistent({
                phone: current.client.phone,
                sender: "admin",
                text: msg,
                messageId: wa.messageId,
                status: "delivered",
            });
        }
    }

    const now = new Date().toISOString();
    const next = structuredClone(current);
    next.stripeSessionId = sData.id;
    next.updatedAt = now;
    next.events = [
        ...(next.events || []),
        {
            at: now,
            type: "stripe_link_generated",
            actor: "admin",
            note: `Lien Stripe ${amountEur} € généré (email=${emailSent ? "oui" : "non"}, wa=${whatsappSent ? "oui" : "non"})`,
        },
    ];
    const saved = await store.save(next, current.version);

    return NextResponse.json({
        url: sData.url,
        sessionId: sData.id,
        amountEur,
        emailSent,
        whatsappSent,
        booking: saved,
    });
}
