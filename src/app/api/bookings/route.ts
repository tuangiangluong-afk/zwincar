import { NextResponse } from "next/server";
import { DEFAULT_HUB_DISTRIBUTION } from "@/lib/affiliate";
import { randomBytes } from "node:crypto";
import {
    buildVoucher,
    generateBookingRef,
    isValidBookingRef,
    quoteBooking,
    toPublicBooking,
    validateCreateBooking,
    localizeVehicleName,
    localizeMeetingPointText,
    type BookingRecord,
} from "@/lib/booking-engine";
import { getBookingStore } from "@/lib/booking-store";
import { findHub, findVehicle, toVehicleRate } from "@/lib/fleet";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp, jsonError, readJson, tooManyRequests } from "@/lib/api-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`bookings:create:${ip}`, 8, 10 * 60 * 1000);
    if (!limit.allowed) return tooManyRequests(limit.retryAfterSeconds);

    const body = await readJson(request);
    if (!body) return jsonError("Corps de requête JSON invalide", 400);

    const validation = validateCreateBooking(body);
    if (!validation.ok) {
        return jsonError("Réservation invalide", 422, { details: validation.errors });
    }

    const input = validation.value;
    const vehicle = findVehicle(input.vehicleId);
    if (!vehicle) return jsonError("Véhicule inconnu", 404);

    const hub = findHub(input.pickupHub);
    if (!hub) return jsonError("Agence de départ inconnue", 404);
    // Ville sans agence signée : pas de réservation directe ni d'acompte encaissé, seulement l'affiliation.
    if (DEFAULT_HUB_DISTRIBUTION[hub.slug] === "affiliate") {
        return jsonError("Réservation directe pas encore ouverte dans cette ville.", 409);
    }

    const returnHub = input.returnHub ? findHub(input.returnHub) : hub;
    if (!returnHub) return jsonError("Agence de restitution inconnue", 404);

    // Le client n'envoie JAMAIS de prix : tout est recalculé ici à partir du catalogue.
    let quote;
    try {
        quote = quoteBooking({
            vehicle: toVehicleRate(vehicle),
            pickupDate: input.pickupDate,
            pickupTime: input.pickupTime,
            returnDate: input.returnDate,
            returnTime: input.returnTime,
            pickupHub: hub.slug,
            returnHub: returnHub.slug,
            upsells: input.upsells,
            driverAge: input.driverAge,
            currency: input.currency,
        });
    } catch (error) {
        return jsonError(error instanceof Error ? error.message : "Devis impossible", 422);
    }

    const store = getBookingStore();
    let ref = generateBookingRef();
    for (let attempt = 0; attempt < 5; attempt += 1) {
        const existing = await store.get(ref);
        if (!existing) break;
        ref = generateBookingRef();
    }
    if (!isValidBookingRef(ref)) return jsonError("Référence de dossier invalide", 500);

    const now = new Date().toISOString();
    const record: BookingRecord = {
        ref,
        version: 1,
        status: "awaiting_payment",
        locale: input.locale,
        createdAt: now,
        updatedAt: now,
        accessToken: randomBytes(24).toString("hex"),
        client: input.client,
        rental: {
            vehicleId: vehicle.id,
            vehicleName: localizeVehicleName(vehicle.name, input.locale),
            vehicleCategory: vehicle.category,
            vehicleImage: vehicle.image,
            transmission: vehicle.transmission,
            pickupHub: hub.slug,
            hubName: hub.name,
            returnHub: returnHub.slug,
            airportCode: hub.airportCode,
            meetingPointDetail: localizeMeetingPointText(hub.meetingPointDetail, hub.slug, input.locale),
            pickupDate: input.pickupDate,
            pickupTime: input.pickupTime,
            returnDate: input.returnDate,
            returnTime: input.returnTime,
            days: quote.days,
        },
        quote,
        paidEur: 0,
        attribution: input.attribution,
        events: [{ at: now, type: "booking_created", actor: "client" }],
        lifecycleSent: [],
    };

    try {
        await store.create(record);
    } catch (error) {
        console.error("Booking create error:", error);
        return jsonError("Impossible d'enregistrer la réservation", 500);
    }

    const origin = request.headers.get("origin") || process.env.NEXT_PUBLIC_SITE_URL || "https://zwincar.com";

    // Alerte email immédiate à l'administrateur dès création du dossier (avant même Stripe)
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
        const adminEmail = process.env.ADMIN_ALERT_EMAIL || process.env.CONTACT_DESTINATION_EMAIL || "hello@zwincar.com";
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
                    reply_to: record.client.email,
                    to: [adminEmail],
                    subject: `📝 [ZwinCar] Nouvelle demande ${record.ref} • ${record.rental.vehicleName} (${record.rental.hubName})`,
                    text: [
                        `Un client vient de valider le formulaire de réservation (en attente de paiement Stripe : ${quote.acompteEur} €) :`,
                        ``,
                        `• Référence : ${record.ref}`,
                        `• Client : ${record.client.fullName}`,
                        `• Email : ${record.client.email}`,
                        `• Téléphone : ${record.client.phone || "Non renseigné"}`,
                        `• Véhicule : ${record.rental.vehicleName}`,
                        `• Hub : ${record.rental.hubName} (${record.rental.airportCode})`,
                        `• Dates : Du ${record.rental.pickupDate} (${record.rental.pickupTime}) au ${record.rental.returnDate} (${record.rental.returnTime}) — ${record.rental.days} j`,
                        `• Total : ${quote.totalEur} € (Acompte ${quote.acompteEur} € / Solde ${quote.balanceMad} MAD)`,
                        `• Option : ${quote.hasZeroDeposit ? "Franchise Zéro (0 € caution)" : "Standard (300 € caution)"}`,
                        `• Source : ${record.attribution?.source || "Direct"}${record.attribution?.landingPage ? ` (Landing : ${record.attribution.landingPage})` : ""}${record.attribution?.referrer ? ` | Ref : ${record.attribution.referrer}` : ""}`,
                        ``,
                        `Dossier : ${origin}/admin`,
                    ].join("\n"),
                }),
            });
        } catch (err) {
            console.error("Admin lead alert email error:", err);
        }
    }

    return NextResponse.json(
        {
            booking: toPublicBooking(record),
            voucher: buildVoucher(record),
            accessToken: record.accessToken,
            voucherUrl: `${origin}/booking/${record.ref}?t=${record.accessToken}`,
            payment: { amountEur: quote.acompteEur, amountMad: quote.acompteMad, currency: "EUR" },
        },
        { status: 201 }
    );
}
