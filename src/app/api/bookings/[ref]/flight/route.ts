import { NextResponse } from "next/server";
import { VersionConflictError, getBookingStore } from "@/lib/booking-store";
import { authorizeBooking, jsonError, readJson, unauthorized } from "@/lib/api-helpers";
import { notifyVendorBookingUpdate } from "@/lib/vendor-notify";
import { normalizeFlightNumber } from "@/lib/booking-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ ref: string }> }) {
    const { ref } = await params;
    const body = (await readJson(request)) ?? {};
    const store = getBookingStore();
    const record = await store.get(ref.toUpperCase());

    const token = typeof body.token === "string" ? body.token : null;
    const email = typeof body.email === "string" ? body.email : null;
    if (!authorizeBooking(record, { token, email })) return unauthorized();

    const flight = normalizeFlightNumber(typeof body.flightNumber === "string" ? body.flightNumber : "");
    if (!flight) return jsonError("Numéro de vol invalide (ex : AF1234).", 400);
    if (record.status === "cancelled" || record.status === "completed") return jsonError("Dossier clôturé.", 409);
    if (record.client.flightNumber === flight) return NextResponse.json({ flightNumber: flight });

    const now = new Date().toISOString();
    try {
        const saved = await store.save(
            {
                ...record,
                client: { ...record.client, flightNumber: flight },
                updatedAt: now,
                events: [...record.events, { at: now, type: "flight_updated", actor: "client" as const, note: flight }],
            },
            record.version
        );
        if (saved.status === "confirmed") {
            await notifyVendorBookingUpdate(saved, "flight").catch((e) => console.error("Flight vendor notify error:", e));
        }
        return NextResponse.json({ flightNumber: flight }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
        if (error instanceof VersionConflictError) return jsonError("Le dossier a changé entre-temps, rechargez la page.", 409);
        console.error("Flight update error:", error);
        return jsonError("Enregistrement impossible pour le moment.", 500);
    }
}
