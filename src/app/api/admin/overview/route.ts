import { NextResponse } from "next/server";
import { getAdminFromToken, extractAdminToken } from "@/lib/admin-auth";
import { getBookingStore } from "@/lib/booking-store";
import { moroccoToday, readiness, upcomingItems } from "@/lib/ops-digest";
import { listAllVendorAgencies } from "@/lib/vendor-store";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:overview:${ip}`, 30, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const token = extractAdminToken(request);
    if (!token) return jsonError("Authentification requise", 401);

    const admin = getAdminFromToken(token);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    const store = getBookingStore();
    const allBookings = await store.list();
    const agencies = listAllVendorAgencies();

    // Calculs financiers consolidés
    let gmvEur = 0;
    let gmvMad = 0;
    let acompteStripeEur = 0;
    let soldeTerrainEur = 0;
    let soldeTerrainMad = 0;
    let cautionsTotalEur = 0;

    const statusCounts: Record<string, number> = {
        awaiting_payment: 0,
        confirmed: 0,
        checked_in: 0,
        completed: 0,
        cancelled: 0,
    };

    const hubCounts: Record<string, number> = {};

    // Chiffres d'affaires : uniquement les dossiers payés (ni annulés, ni en attente de paiement).
    const PAID = new Set(["confirmed", "checked_in", "checked_out", "completed"]);
    for (const b of allBookings) {
        statusCounts[b.status] = (statusCounts[b.status] || 0) + 1;
        if (!PAID.has(b.status)) continue;
        gmvEur += b.quote.totalEur;
        gmvMad += b.quote.totalMad;
        acompteStripeEur += b.paidEur || 0;
        soldeTerrainEur += b.quote.balanceEur;
        soldeTerrainMad += b.quote.balanceMad;
        cautionsTotalEur += b.quote.depositEur;
        const hub = b.rental.pickupHub;
        hubCounts[hub] = (hubCounts[hub] || 0) + 1;
    }

    // Format bookings list for table view (triées par date décroissante)
    const formattedBookings = allBookings
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((b) => ({
            ref: b.ref,
            status: b.status,
            clientName: b.client.fullName,
            clientPhone: b.client.phone,
            clientEmail: b.client.email,
            flightNumber: b.client.flightNumber || null,
            vehicleName: b.rental.vehicleName,
            pickupHub: b.rental.pickupHub,
            returnHub: b.rental.returnHub,
            pickupDate: b.rental.pickupDate,
            returnDate: b.rental.returnDate,
            days: b.rental.days,
            totalEur: b.quote.totalEur,
            totalMad: b.quote.totalMad,
            acompteEur: b.paidEur || 0,
            balanceEur: b.quote.balanceEur,
            balanceMad: b.quote.balanceMad,
            depositEur: b.quote.depositEur,
            hasZeroDeposit: b.quote.hasZeroDeposit,
            kycVerified: b.kyc?.verified ?? false,
            missing: b.status === "confirmed" ? readiness(b).missing : [],
            source: b.attribution?.source || "Direct",
            landingPage: b.attribution?.landingPage || null,
            createdAt: b.createdAt,
            accessToken: b.accessToken,
        }));

    return NextResponse.json({
        admin: { email: admin.email, name: admin.name, role: admin.role },
        kpis: {
            totalBookingsCount: allBookings.length,
            gmvEur,
            gmvMad,
            acompteStripeEur,
            soldeTerrainEur,
            soldeTerrainMad,
            cautionsTotalEur,
            totalAgenciesCount: agencies.length,
            totalFleetVehicles: agencies.reduce((acc, a) => acc + a.fleetCount, 0),
        },
        statusCounts,
        hubCounts,
        bookings: formattedBookings,
        // Remises et retours des 7 prochains jours, avec ce qui manque pour chaque dossier.
        upcoming: upcomingItems(allBookings, moroccoToday(), moroccoToday(new Date(), 7)),
        today: moroccoToday(),
        agencies,
    });
}
