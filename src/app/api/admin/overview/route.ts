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
    const hubStats = new Map<string, { hub: string; paidCount: number; leadsCount: number; gmvEur: number }>();
    const vehicleStats = new Map<string, { vehicleName: string; paidCount: number; leadsCount: number; gmvEur: number }>();
    const sourceStats = new Map<string, { source: string; paidCount: number; leadsCount: number }>();

    // Chiffres d'affaires : uniquement les dossiers payés (ni annulés, ni en attente de paiement).
    const PAID = new Set(["confirmed", "checked_in", "checked_out", "completed"]);
    let paidCount = 0;
    let totalPaidDays = 0;
    let zeroDepositPaidCount = 0;
    let paidLast30 = 0;
    let leadsLast30 = 0;
    const thirtyDaysAgoMs = Date.now() - 30 * 86_400_000;

    for (const b of allBookings) {
        statusCounts[b.status] = (statusCounts[b.status] || 0) + 1;
        const isPaid = PAID.has(b.status);
        const createdMs = Date.parse(b.createdAt);
        const isLast30 = Number.isFinite(createdMs) && createdMs >= thirtyDaysAgoMs;

        if (isLast30) {
            leadsLast30 += 1;
            if (isPaid) paidLast30 += 1;
        }

        const hubKey = b.rental.hubName || b.rental.pickupHub;
        const hEntry = hubStats.get(hubKey) || { hub: hubKey, paidCount: 0, leadsCount: 0, gmvEur: 0 };
        hEntry.leadsCount += 1;

        const vKey = b.rental.vehicleName;
        const vEntry = vehicleStats.get(vKey) || { vehicleName: vKey, paidCount: 0, leadsCount: 0, gmvEur: 0 };
        vEntry.leadsCount += 1;

        const sKey = b.attribution?.source || "Direct";
        const sEntry = sourceStats.get(sKey) || { source: sKey, paidCount: 0, leadsCount: 0 };
        sEntry.leadsCount += 1;

        if (isPaid) {
            paidCount += 1;
            totalPaidDays += b.rental.days;
            if (b.quote.hasZeroDeposit) zeroDepositPaidCount += 1;

            gmvEur += b.quote.totalEur;
            gmvMad += b.quote.totalMad;
            acompteStripeEur += b.paidEur || 0;
            soldeTerrainEur += b.quote.balanceEur;
            soldeTerrainMad += b.quote.balanceMad;
            cautionsTotalEur += b.quote.depositEur;
            const hub = b.rental.pickupHub;
            hubCounts[hub] = (hubCounts[hub] || 0) + 1;

            hEntry.paidCount += 1;
            hEntry.gmvEur += b.quote.totalEur;
            vEntry.paidCount += 1;
            vEntry.gmvEur += b.quote.totalEur;
            sEntry.paidCount += 1;
        }

        hubStats.set(hubKey, hEntry);
        vehicleStats.set(vKey, vEntry);
        sourceStats.set(sKey, sEntry);
    }

    const withConversion = <T extends { paidCount: number; leadsCount: number }>(rows: T[]) =>
        rows
            .sort((a, b) => b.paidCount - a.paidCount || b.leadsCount - a.leadsCount)
            .map((r) => ({
                ...r,
                conversionPct: r.leadsCount > 0 ? Math.round((r.paidCount / r.leadsCount) * 100) : 0,
            }));

    const analytics = {
        paidCount,
        leadsCount: allBookings.length,
        avgBasketEur: paidCount > 0 ? Math.round(gmvEur / paidCount) : 0,
        avgMarginEur: paidCount > 0 ? Math.round(acompteStripeEur / paidCount) : 0,
        avgDays: paidCount > 0 ? Math.round((totalPaidDays / paidCount) * 10) / 10 : 0,
        conversionRatePct: allBookings.length > 0 ? Math.round((paidCount / allBookings.length) * 100) : 0,
        zeroDepositRatePct: paidCount > 0 ? Math.round((zeroDepositPaidCount / paidCount) * 100) : 0,
        paidPerDay30d: Math.round((paidLast30 / 30) * 100) / 100,
        leadsPerDay30d: Math.round((leadsLast30 / 30) * 100) / 100,
        topHubs: withConversion([...hubStats.values()]),
        topVehicles: withConversion([...vehicleStats.values()]).slice(0, 8),
        topSources: withConversion([...sourceStats.values()]),
    };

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
        analytics,
        bookings: formattedBookings,
        // Remises et retours des 7 prochains jours, avec ce qui manque pour chaque dossier.
        upcoming: upcomingItems(allBookings, moroccoToday(), moroccoToday(new Date(), 7)),
        today: moroccoToday(),
        agencies,
    });
}
