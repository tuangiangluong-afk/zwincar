import { NextResponse } from "next/server";
import { extractAdminToken, getAdminFromToken, isSuperAdmin } from "@/lib/admin-auth";
import { getBookingStore } from "@/lib/booking-store";
import { jsonError } from "@/lib/api-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIVE_LEDGER_STATUSES = new Set(["confirmed", "checked_in", "checked_out", "completed"]);

export interface PartnerLedgerRow {
    partnerId: string;
    partnerName: string;
    bookingsCount: number;
    clientTotalEur: number;
    stripePaidEur: number;
    cashCollectedByPartnerMad: number;
    partnerNetCostMad: number;
    /** > 0 : le partenaire doit reverser à ZwinCar (cash encaissé > net partenaire) ; < 0 : ZwinCar doit au partenaire. */
    netBalanceMad: number;
    estimatedMarginEur: number;
    refs: string[];
}

export async function GET(request: Request) {
    const token = extractAdminToken(request);
    const admin = token ? getAdminFromToken(token) : null;
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);
    if (!isSuperAdmin(admin)) return jsonError("Soldes financiers réservés au Super Admin", 403);

    const bookings = await getBookingStore().list();
    const map = new Map<string, PartnerLedgerRow>();

    for (const b of bookings) {
        if (!ACTIVE_LEDGER_STATUSES.has(b.status) || !b.assignedVendor) continue;
        const key = b.assignedVendor.id || b.assignedVendor.name;
        const existing = map.get(key) || {
            partnerId: b.assignedVendor.id,
            partnerName: b.assignedVendor.name,
            bookingsCount: 0,
            clientTotalEur: 0,
            stripePaidEur: 0,
            cashCollectedByPartnerMad: 0,
            partnerNetCostMad: 0,
            netBalanceMad: 0,
            estimatedMarginEur: 0,
            refs: [],
        };

        const cashMad = b.assignedVendor.balanceMad ?? b.quote.balanceMad ?? 0;
        const netMad = b.assignedVendor.netCostMad ?? cashMad;

        existing.bookingsCount += 1;
        existing.clientTotalEur += b.quote.totalEur || 0;
        existing.stripePaidEur += b.paidEur || 0;
        existing.cashCollectedByPartnerMad += cashMad;
        existing.partnerNetCostMad += netMad;
        existing.netBalanceMad = existing.cashCollectedByPartnerMad - existing.partnerNetCostMad;
        existing.estimatedMarginEur = Math.round(existing.clientTotalEur - existing.partnerNetCostMad / 11);
        existing.refs.push(b.ref);

        map.set(key, existing);
    }

    const ledger = Array.from(map.values()).sort((a, b) => b.bookingsCount - a.bookingsCount);
    return NextResponse.json({ ledger });
}
