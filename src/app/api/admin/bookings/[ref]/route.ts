import { NextResponse } from "next/server";
import { extractAdminToken, getAdminFromToken, isSuperAdmin } from "@/lib/admin-auth";
import { getBookingStore } from "@/lib/booking-store";
import { listPartners } from "@/lib/partner-store";
import {
    rentalDays,
    MAD_PER_EUR,
    type BookingOpsChecklist,
    type BookingPartnerQuote,
    type BookingStatus,
} from "@/lib/booking-engine";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function requireAdmin(request: Request) {
    const token = extractAdminToken(request);
    if (!token) return null;
    return getAdminFromToken(token);
}

const VALID_STATUSES = new Set<BookingStatus>([
    "awaiting_payment",
    "confirmed",
    "checked_in",
    "checked_out",
    "completed",
    "cancelled",
    "no_show",
    "expired",
]);

export async function GET(request: Request, context: { params: Promise<{ ref: string }> }) {
    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    const { ref } = await context.params;
    const store = getBookingStore();
    const record = await store.get(ref.toUpperCase());
    if (!record) return jsonError("Réservation introuvable", 404);

    const partners = await listPartners();
    const superAdmin = isSuperAdmin(admin);
    const sanitizedBooking = superAdmin
        ? record
        : {
              ...record,
              partnerOwedEur: undefined,
              assignedVendor: record.assignedVendor
                  ? { ...record.assignedVendor, netCostMad: undefined }
                  : undefined,
          };
    return NextResponse.json({ booking: sanitizedBooking, partners, role: admin.role, isSuperAdmin: superAdmin });
}

export async function PATCH(request: Request, context: { params: Promise<{ ref: string }> }) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:booking:patch:${ip}`, 40, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    const { ref } = await context.params;
    const store = getBookingStore();
    const current = await store.get(ref.toUpperCase());
    if (!current) return jsonError("Réservation introuvable", 404);

    let body: {
        status?: BookingStatus;
        client?: Partial<typeof current.client>;
        rental?: Partial<typeof current.rental>;
        quote?: Partial<{
            totalEur: number;
            acompteEur: number;
            balanceEur: number;
            balanceMad: number;
            depositEur: number;
            hasZeroDeposit: boolean;
            upsells: string[];
        }>;
        kyc?: Partial<{
            driverAge: number;
            licenseNumber: string;
            verified: boolean;
        }>;
        paidEur?: number;
        assignedVendor?: {
            id: string;
            name: string;
            phone: string;
            email?: string;
            lang?: "fr" | "ar";
            balanceMad?: number;
            netCostMad?: number;
            pisteAllowed?: boolean;
        } | null;
        partnerQuotes?: BookingPartnerQuote[];
        opsChecklist?: BookingOpsChecklist;
        internalNotes?: string;
        auditNote?: string;
    } = {};

    try {
        body = await request.json();
    } catch {
        return jsonError("Corps JSON invalide", 400);
    }

    const now = new Date().toISOString();
    const next = structuredClone(current);

    if (body.status && VALID_STATUSES.has(body.status)) {
        next.status = body.status;
    }

    if (body.client) {
        next.client = {
            ...next.client,
            fullName: body.client.fullName !== undefined ? body.client.fullName.trim() : next.client.fullName,
            email: body.client.email !== undefined ? body.client.email.trim() : next.client.email,
            phone: body.client.phone !== undefined ? body.client.phone.trim() : next.client.phone,
            flightNumber:
                body.client.flightNumber !== undefined ? body.client.flightNumber.trim() : next.client.flightNumber,
            notes: body.client.notes !== undefined ? body.client.notes : next.client.notes,
        };
    }

    const prevPickupDate = next.rental.pickupDate;
    if (body.rental) {
        next.rental = {
            ...next.rental,
            ...body.rental,
        };
        try {
            const computedDays = rentalDays(
                next.rental.pickupDate,
                next.rental.pickupTime,
                next.rental.returnDate,
                next.rental.returnTime
            );
            next.rental.days = computedDays;
            next.quote.days = computedDays;
        } catch {
            // Keep existing days if dates are partially edited
        }
        if (next.rental.pickupDate !== prevPickupDate) {
            // Évite les faux rappels J-1 sur l'ancienne date
            next.lifecycleSent = (next.lifecycleSent || []).filter((k) => !k.endsWith(":j1_pickup"));
        }
    }

    if (body.quote) {
        if (typeof body.quote.totalEur === "number" && Number.isFinite(body.quote.totalEur)) {
            next.quote.totalEur = Math.max(0, Math.round(body.quote.totalEur));
            next.quote.totalMad = next.quote.totalEur * MAD_PER_EUR;
        }
        if (typeof body.quote.acompteEur === "number" && Number.isFinite(body.quote.acompteEur)) {
            next.quote.acompteEur = Math.max(0, Math.round(body.quote.acompteEur));
            next.quote.acompteMad = next.quote.acompteEur * MAD_PER_EUR;
        }
        if (typeof body.quote.balanceEur === "number" && Number.isFinite(body.quote.balanceEur)) {
            next.quote.balanceEur = Math.max(0, Math.round(body.quote.balanceEur));
        }
        if (typeof body.quote.balanceMad === "number" && Number.isFinite(body.quote.balanceMad)) {
            next.quote.balanceMad = Math.max(0, Math.round(body.quote.balanceMad));
        }
        if (typeof body.quote.depositEur === "number" && Number.isFinite(body.quote.depositEur)) {
            next.quote.depositEur = Math.max(0, Math.round(body.quote.depositEur));
            next.quote.depositMad = next.quote.depositEur * MAD_PER_EUR;
        }
        if (typeof body.quote.hasZeroDeposit === "boolean") {
            next.quote.hasZeroDeposit = body.quote.hasZeroDeposit;
            if (body.quote.hasZeroDeposit) {
                next.quote.depositEur = 0;
                next.quote.depositMad = 0;
            }
        }
        if (Array.isArray(body.quote.upsells)) {
            next.quote.upsells = body.quote.upsells.filter((u) => typeof u === "string");
        }
    }

    if (body.kyc) {
        const prevKyc = next.kyc || {
            uploadedAt: now,
            verified: false,
            driverAge: 25,
            licenseNumber: "",
        };
        next.kyc = {
            ...prevKyc,
            driverAge:
                typeof body.kyc.driverAge === "number" && Number.isFinite(body.kyc.driverAge)
                    ? Math.max(18, Math.round(body.kyc.driverAge))
                    : prevKyc.driverAge,
            licenseNumber:
                typeof body.kyc.licenseNumber === "string" ? body.kyc.licenseNumber.trim() : prevKyc.licenseNumber,
            verified: typeof body.kyc.verified === "boolean" ? body.kyc.verified : prevKyc.verified,
        };
    }

    if (typeof body.paidEur === "number" && Number.isFinite(body.paidEur)) {
        next.paidEur = Math.max(0, Math.round(body.paidEur));
    }

    const superAdmin = isSuperAdmin(admin);
    if (body.assignedVendor === null) {
        delete next.assignedVendor;
    } else if (body.assignedVendor) {
        const sameVendor = current.assignedVendor?.id === body.assignedVendor.id;
        // CRITICAL: un agent ops ne voit pas netCostMad et ne doit JAMAIS l'écraser en sauvegardant
        const preservedNetCostMad = superAdmin
            ? body.assignedVendor.netCostMad
            : sameVendor
              ? current.assignedVendor?.netCostMad
              : undefined;
        next.assignedVendor = {
            id: body.assignedVendor.id,
            name: body.assignedVendor.name,
            phone: body.assignedVendor.phone,
            email: body.assignedVendor.email,
            lang: body.assignedVendor.lang === "ar" ? "ar" : "fr",
            balanceMad: body.assignedVendor.balanceMad,
            netCostMad: preservedNetCostMad,
            pisteAllowed: body.assignedVendor.pisteAllowed,
            assignedAt: sameVendor && current.assignedVendor ? current.assignedVendor.assignedAt : now,
        };
    }

    if (Array.isArray(body.partnerQuotes)) {
        next.partnerQuotes = body.partnerQuotes;
    }

    if (body.opsChecklist) {
        next.opsChecklist = { ...(next.opsChecklist || {}), ...body.opsChecklist };
    }

    if (body.internalNotes !== undefined) {
        next.internalNotes = body.internalNotes;
    }

    next.updatedAt = now;
    next.events = [
        ...(next.events || []),
        {
            at: now,
            type: "ops_updated",
            actor: "admin",
            note: body.auditNote || `Mis à jour par ${admin.email}`,
        },
    ];

    try {
        const saved = await store.save(next, current.version);
        const sanitized = superAdmin
            ? saved
            : {
                  ...saved,
                  partnerOwedEur: undefined,
                  assignedVendor: saved.assignedVendor
                      ? { ...saved.assignedVendor, netCostMad: undefined }
                      : undefined,
              };
        return NextResponse.json({ booking: sanitized, isSuperAdmin: superAdmin });
    } catch (err) {
        return jsonError(err instanceof Error ? err.message : "Erreur sauvegarde dossier", 500);
    }
}
