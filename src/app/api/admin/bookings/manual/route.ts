import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getAdminFromToken } from "@/lib/admin-auth";
import { getBookingStore } from "@/lib/booking-store";
import {
    generateBookingRef,
    MAD_PER_EUR,
    rentalDays,
    type BookingRecord,
    type Transmission,
} from "@/lib/booking-engine";
import { MOROCCAN_HUBS } from "@/lib/morocco-data";
import { listAllVendorAgencies } from "@/lib/vendor-store";
import type { Locale } from "@/lib/i18n";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
    const cookieStore = await cookies();
    const token = cookieStore.get("zwincar_admin_token")?.value;
    const admin = token ? getAdminFromToken(token) : null;
    const authHeader = request.headers.get("authorization");
    const adminSecret = process.env.ADMIN_JWT_SECRET;
    const isHeaderAuthed = Boolean(
        adminSecret &&
        authHeader &&
        authHeader.replace(/^Bearer\s+/i, "") === adminSecret
    );

    if (!admin && !isHeaderAuthed) {
        return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    let body: Record<string, unknown>;
    try {
        body = (await request.json()) as Record<string, unknown>;
    } catch {
        return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
    }

    const clientName = String(body.clientName || "").trim();
    const clientEmail = String(body.clientEmail || "").trim().toLowerCase();
    const clientPhone = String(body.clientPhone || "").trim();
    const vehicleName = String(body.vehicleName || "").trim();
    const pickupHub = String(body.pickupHub || "marrakech").trim().toLowerCase();
    const returnHub = String(body.returnHub || pickupHub).trim().toLowerCase();
    const pickupDate = String(body.pickupDate || "").trim();
    const pickupTime = String(body.pickupTime || "10:00").trim();
    const returnDate = String(body.returnDate || "").trim();
    const returnTime = String(body.returnTime || "10:00").trim();

    if (!clientName || !clientEmail || !vehicleName || !pickupDate || !returnDate) {
        return NextResponse.json(
            { error: "Champs requis : client, email, véhicule, dates départ/retour." },
            { status: 400 }
        );
    }

    let days = 1;
    try {
        days = rentalDays(pickupDate, pickupTime, returnDate, returnTime);
    } catch (err) {
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "Dates invalides" },
            { status: 400 }
        );
    }

    const paidEur = Math.max(0, Math.round(Number(body.paidEur || 0)));
    const totalEur = Math.max(paidEur, Math.round(Number(body.totalEur || paidEur)));
    const balanceMad = Math.max(
        0,
        Math.round(Number(body.balanceMad ?? Math.max(0, totalEur - paidEur) * MAD_PER_EUR))
    );
    const balanceEur = Math.round(balanceMad / MAD_PER_EUR);
    const depositEur = Math.max(0, Math.round(Number(body.depositEur || 0)));
    const depositMad = depositEur * MAD_PER_EUR;
    const hasZeroDeposit = depositEur === 0;
    const transmission: Transmission =
        body.transmission === "Automatique" ? "Automatique" : "Manuelle";
    const locale: Locale = ["fr", "en", "es", "nl"].includes(String(body.locale))
        ? (String(body.locale) as Locale)
        : "fr";

    const rawRef = String(body.ref || "").trim().toUpperCase();
    const ref = rawRef && /^ZW-[A-Z0-9-]{4,12}$/.test(rawRef) ? rawRef : generateBookingRef();

    const pHub = MOROCCAN_HUBS.find((h) => h.slug === pickupHub);
    const rHub = MOROCCAN_HUBS.find((h) => h.slug === returnHub);
    const hubName =
        pHub && rHub && pHub.slug !== rHub.slug
            ? `${pHub.name} → ${rHub.name}`
            : pHub?.name || pickupHub;

    const assignedVendorId = String(body.assignedVendorId || "").trim();
    const agency = assignedVendorId
        ? listAllVendorAgencies().find((a) => a.id === assignedVendorId)
        : undefined;

    const now = new Date().toISOString();
    const flightNumber = String(body.flightNumber || "").trim() || undefined;
    const notes = String(body.notes || "").trim() || undefined;
    const stripeSessionId = String(body.stripeSessionId || "").trim() || undefined;

    const record: BookingRecord = {
        ref,
        version: 1,
        status: "confirmed",
        locale,
        createdAt: now,
        updatedAt: now,
        accessToken: randomBytes(16).toString("hex"),
        client: {
            fullName: clientName,
            email: clientEmail,
            phone: clientPhone,
            flightNumber,
            notes,
        },
        rental: {
            vehicleId: String(body.vehicleId || "manual-vehicle"),
            vehicleName,
            transmission,
            pickupHub,
            hubName,
            returnHub,
            airportCode: pHub?.airportCode,
            meetingPointDetail: String(body.meetingPointDetail || pHub?.meetingPointDetail || "").trim() || undefined,
            pickupDate,
            pickupTime,
            returnDate,
            returnTime,
            days,
        },
        quote: {
            currency: "EUR",
            days,
            dailyRateEur: Math.round(totalEur / days),
            dailyRateMad: Math.round((totalEur / days) * MAD_PER_EUR),
            seasonLabel: "Tarif manuel (Stripe)",
            seasonMultiplier: 1,
            discountRate: 0,
            lines: [
                {
                    id: "base",
                    kind: "base",
                    label: `${vehicleName} (${days} j)`,
                    amountEur: totalEur,
                    amountMad: totalEur * MAD_PER_EUR,
                },
            ],
            baseEur: totalEur,
            baseMad: totalEur * MAD_PER_EUR,
            extrasEur: 0,
            extrasMad: 0,
            totalEur,
            totalMad: totalEur * MAD_PER_EUR,
            acompteEur: paidEur,
            acompteMad: paidEur * MAD_PER_EUR,
            balanceEur,
            balanceMad,
            depositEur,
            depositMad,
            hasZeroDeposit,
            youngDriver: false,
            crossHub: pickupHub !== returnHub,
            upsells: hasZeroDeposit ? ["franchise-zero"] : [],
        },
        paidEur,
        stripeSessionId,
        assignedVendor: agency
            ? {
                  id: agency.id,
                  name: agency.agencyName,
                  phone: agency.dispatchPhone247 || agency.managerPhone,
                  email: agency.managerEmail,
                  lang: agency.preferredLang === "ar" ? "ar" : "fr",
                  balanceMad,
                  assignedAt: now,
              }
            : undefined,
        attribution: { source: "manual-stripe" },
        lifecycleSent: [],
        events: [
            {
                at: now,
                type: "manual_booking_created",
                actor: "system",
                note: `Créée manuellement depuis /admin (${paidEur} € payés Stripe${
                    stripeSessionId ? ` · ${stripeSessionId}` : ""
                }${notes ? ` · ${notes}` : ""}).`,
            },
        ],
    };

    try {
        const saved = await getBookingStore().create(record);
        return NextResponse.json({ ok: true, ref: saved.ref, booking: saved });
    } catch (error) {
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Création impossible" },
            { status: 409 }
        );
    }
}
