import { NextResponse } from "next/server";
import { getVendorFromToken, getVendorHubBookings, isDemoAgency } from "@/lib/vendor-store";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractToken(request: Request): string | null {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
        return authHeader.substring(7).trim();
    }
    const cookieHeader = request.headers.get("cookie") || "";
    const match = cookieHeader.match(/zwincar_vendor_token=([^;]+)/);
    return match ? match[1].trim() : null;
}

export async function GET(request: Request) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`vendor:bookings:${ip}`, 30, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const token = extractToken(request);
    if (!token) return jsonError("Non authentifié", 401);

    const agency = getVendorFromToken(token);
    if (!agency) return jsonError("Session loueur invalide", 401);

    const bookings = await getVendorHubBookings(agency.cityHub, agency.id, {
        phone: agency.dispatchPhone247 || agency.managerPhone,
        email: agency.managerEmail,
        name: agency.agencyName,
    });

    // Format for vendor operational dashboard (strictly operational info — never ZwinCar internal margin)
    const formatted = bookings.map((b) => {
        const partnerNetMad = b.assignedVendor?.netCostMad ?? b.assignedVendor?.balanceMad ?? b.quote.balanceMad;
        const balanceOnSiteMad = b.assignedVendor?.balanceMad ?? b.quote.balanceMad;
        const balanceOnSiteEur = Math.round(balanceOnSiteMad / 11);
        const visibleAttachments = (b.attachments || [])
            .filter((att) => att.visibleToVendor)
            .map((att) => ({
                id: att.id,
                name: att.name,
                category: att.category,
                url: att.url,
                mimeType: att.mimeType,
                uploadedAt: att.uploadedAt,
            }));

        return {
            ref: b.ref,
            status: b.status,
            assignedToMe: Boolean(b.assignedVendor),
            assignedAt: b.assignedVendor?.assignedAt || null,
            pisteAllowed: b.assignedVendor?.pisteAllowed ?? null,
            client: {
                fullName: b.client.fullName,
                phone: b.client.phone,
                email: b.client.email,
                flightNumber: b.client.flightNumber || "Non spécifié",
                notes: b.client.notes || "",
            },
            rental: {
                vehicleId: b.rental.vehicleId,
                vehicleName: b.rental.vehicleName,
                pickupHub: b.rental.pickupHub,
                hubName: b.rental.hubName,
                airportCode: b.rental.airportCode,
                meetingPointDetail: b.rental.meetingPointDetail,
                pickupDate: b.rental.pickupDate,
                pickupTime: b.rental.pickupTime,
                returnDate: b.rental.returnDate,
                returnTime: b.rental.returnTime,
                days: b.rental.days,
            },
            financials: {
                partnerNetMad,
                balanceOnSiteEur,
                balanceOnSiteMad,
                depositEur: b.quote.depositEur,
                hasZeroDeposit: b.quote.hasZeroDeposit,
            },
            attachments: visibleAttachments,
            checkin: b.checkin || null,
            checkout: b.checkout || null,
            kyc: b.kyc || null,
            createdAt: b.createdAt,
        };
    });

    return NextResponse.json({ bookings: formatted, agencyHub: agency.cityHub, isDemo: isDemoAgency(agency.id) });
}
