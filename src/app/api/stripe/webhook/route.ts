import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getBookingStore } from "@/lib/booking-store";
import { notifyVendorNewBooking, notifyClientBookingConfirmed } from "@/lib/whatsapp";
import { getVendorPhoneForHub } from "@/lib/vendor-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET;
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;

function verifySignature(payload: string, header: string | null, secret: string): boolean {
    if (!header) return false;
    const parts = header.split(",").reduce<Record<string, string>>((acc, part) => {
        const [key, value] = part.split("=");
        if (key && value) acc[key.trim()] = value.trim();
        return acc;
    }, {});

    const timestamp = parts["t"];
    const signature = parts["v1"];
    if (!timestamp || !signature) return false;

    const computed = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
    const a = Buffer.from(computed, "utf8");
    const b = Buffer.from(signature, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Webhook Stripe — `checkout.session.completed`.
 *
 * 1. Marque le dossier de location comme payé et confirmé (idempotent).
 * 2. Continue d'alimenter l'ancien tunnel "lead taxi" si le metadata.booking_id
 *    est présent, sans casser l'existant.
 */
export async function POST(request: NextRequest) {
    const payload = await request.text();
    const signature = request.headers.get("stripe-signature");

    if (STRIPE_WEBHOOK_SECRET) {
        if (!verifySignature(payload, signature, STRIPE_WEBHOOK_SECRET)) {
            return NextResponse.json({ error: "Signature invalide" }, { status: 400 });
        }
    } else if (process.env.NODE_ENV === "production") {
        // En production, refuser un webhook non signé : sinon n'importe qui peut
        // marquer des réservations comme payées.
        return NextResponse.json({ error: "STRIPE_WEBHOOK_SECRET manquant" }, { status: 500 });
    } else if (!STRIPE_SECRET_KEY) {
        return NextResponse.json({ error: "Stripe non configuré" }, { status: 500 });
    }

    let event: { type?: string; data?: { object?: Record<string, unknown> } };
    try {
        event = JSON.parse(payload);
    } catch {
        return NextResponse.json({ error: "Payload invalide" }, { status: 400 });
    }

    if (event.type === "checkout.session.completed") {
        const session = (event.data?.object ?? {}) as Record<string, unknown>;
        const metadata = (session.metadata ?? {}) as Record<string, unknown>;
        const ref =
            (typeof metadata.ref === "string" && metadata.ref) ||
            (typeof session.client_reference_id === "string" ? session.client_reference_id : "");

        if (ref && ref.startsWith("ZW-")) {
            try {
                const store = getBookingStore();
                const record = await store.get(ref.toUpperCase());

                if (record && record.status === "awaiting_payment") {
                    const amountPaid =
                        typeof session.amount_total === "number" ? session.amount_total / 100 : record.quote.acompteEur;
                    const now = new Date().toISOString();

                    const updated = {
                        ...record,
                        status: "confirmed" as const,
                        paidEur: Math.max(record.paidEur, Math.round(amountPaid)),
                        pendingPayment: undefined,
                        stripeSessionId: typeof session.id === "string" ? session.id : record.stripeSessionId,
                        updatedAt: now,
                        events: [
                            ...record.events,
                            {
                                at: now,
                                type: "payment_confirmed",
                                actor: "system" as const,
                                note: `${amountPaid} € via Stripe`,
                            },
                        ],
                    };

                    try {
                        await store.save(updated, record.version);

                        // Déclenchement de l'email de confirmation uniquement après paiement validé
                        const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL || "https://zwincar.com";
                        try {
                            await fetch(`${siteOrigin}/api/booking/send-confirmation`, {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                    bookingRef: updated.ref,
                                    locale: updated.locale || "fr",
                                }),
                            });
                        } catch (err) {
                            console.error("Webhook email error:", err);
                        }

                        // Confirmation instantanée par WhatsApp au client (template UTILITY approuvé par Meta)
                        try {
                            await notifyClientBookingConfirmed({
                                clientName: updated.client.fullName,
                                clientPhone: updated.client.phone,
                                ref: updated.ref,
                                vehicleName: updated.rental.vehicleName,
                                hubName: updated.rental.hubName,
                                pickupDate: updated.rental.pickupDate,
                                returnDate: updated.rental.returnDate,
                                balanceMad: updated.quote.balanceMad,
                                locale: updated.locale || "fr",
                            });
                        } catch (err) {
                            console.error("Webhook client WhatsApp error:", err);
                        }

                        // Alerte email immédiate à l'administrateur ZwinCar
                        const resendKey = process.env.RESEND_API_KEY;
                        const adminEmail = process.env.ADMIN_ALERT_EMAIL || process.env.CONTACT_DESTINATION_EMAIL || "hello@zwincar.com";
                        if (resendKey) {
                            const fromEmail = process.env.RESEND_FROM_EMAIL || "ZwinCar <hello@zwincar.com>";
                            try {
                                await fetch("https://api.resend.com/emails", {
                                    method: "POST",
                                    headers: {
                                        "Content-Type": "application/json",
                                        Authorization: `Bearer ${resendKey}`,
                                    },
                                    body: JSON.stringify({
                                        from: fromEmail,
                                        reply_to: updated.client.email,
                                        to: [adminEmail],
                                        subject: `💰 [ZwinCar] Paiement Stripe reçu : ${updated.paidEur} € • ${updated.ref} (${updated.rental.hubName})`,
                                        text: [
                                            `Nouveau paiement Stripe confirmé sur ZwinCar.com :`,
                                            ``,
                                            `• Référence : ${updated.ref}`,
                                            `• Client : ${updated.client.fullName}`,
                                            `• Email : ${updated.client.email}`,
                                            `• Téléphone : ${updated.client.phone || "Non renseigné"}`,
                                            `• N° de vol : ${updated.client.flightNumber || "À confirmer"}`,
                                            `• Véhicule : ${updated.rental.vehicleName}`,
                                            `• Hub : ${updated.rental.hubName} (${updated.rental.airportCode})`,
                                            `• Dates : Du ${updated.rental.pickupDate} (${updated.rental.pickupTime}) au ${updated.rental.returnDate} (${updated.rental.returnTime}) — ${updated.rental.days} j`,
                                            `• Acompte payé (Stripe) : ${updated.paidEur} €`,
                                            `• Solde sur place : ${updated.quote.balanceMad} MAD (~${updated.quote.balanceEur} €)`,
                                            `• Caution : ${updated.quote.hasZeroDeposit ? "0 € (Franchise Zéro)" : "300 € (Standard)"}`,
                                            `• Source : ${updated.attribution?.source || "Direct"}${updated.attribution?.landingPage ? ` (Landing : ${updated.attribution.landingPage})` : ""}`,
                                            ``,
                                            `Ouvrir le Back-Office pour envoyer au loueur : ${siteOrigin}/admin`,
                                        ].join("\n"),
                                    }),
                                });
                            } catch (err) {
                                console.error("Webhook admin email error:", err);
                            }
                        }

                        // Alerte instantanée WhatsApp au loueur du hub (ou au numéro officiel ZwinCar)
                        const vendorPhone = getVendorPhoneForHub(updated.rental.pickupHub) || "212720794046";
                        // Alerte WhatsApp au loueur réel du hub (ou à ZwinCar) ; tracée dans le dossier pour le back-office.
                        try {
                            const alert = await notifyVendorNewBooking({
                            ref: updated.ref,
                            clientName: updated.client.fullName,
                            clientPhone: updated.client.phone,
                            vehicleName: updated.rental.vehicleName,
                            hubName: updated.rental.hubName,
                            airportCode: updated.rental.airportCode,
                            meetingPointDetail: updated.rental.meetingPointDetail,
                            pickupDate: updated.rental.pickupDate,
                            pickupTime: updated.rental.pickupTime,
                            returnDate: updated.rental.returnDate,
                            returnTime: updated.rental.returnTime,
                            days: updated.rental.days,
                            balanceOnSiteMad: updated.quote.balanceMad,
                            balanceOnSiteEur: updated.quote.balanceEur,
                            hasFranchiseZero: updated.quote.hasZeroDeposit,
                            flightNumber: updated.client.flightNumber,
                            vendorPhone,
                        });
                            const at = new Date().toISOString();
                            const latest = await store.get(updated.ref);
                            if (latest) {
                                await store.save(
                                    {
                                        ...latest,
                                        updatedAt: at,
                                        events: [
                                            ...latest.events,
                                            alert.success && !alert.simulated
                                                ? { at, type: "vendor_alerted", actor: "system" as const, note: `WhatsApp ${vendorPhone}` }
                                                : { at, type: "vendor_alert_failed", actor: "system" as const, note: alert.error ?? "WhatsApp simulé (clés Meta absentes)" },
                                        ],
                                    },
                                    latest.version
                                );
                            }
                        } catch (err) {
                            console.error("Webhook WhatsApp alert error:", err);
                        }
                    } catch (error) {
                        // Double livraison du webhook : ce n'est pas une erreur bloquante.
                        console.warn("Webhook: dossier déjà mis à jour", ref, error);
                    }
                }
            } catch (error) {
                console.error("Webhook booking update error:", error);
                return NextResponse.json({ error: "Mise à jour impossible" }, { status: 500 });
            }
        }
    }

    return NextResponse.json({ received: true });
}
