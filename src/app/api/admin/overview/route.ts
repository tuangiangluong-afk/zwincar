import { period, report, radar, source } from "@/lib/admin-report";
import { NextResponse } from "next/server";
import { getAdminFromToken, extractAdminToken } from "@/lib/admin-auth";
import { getBookingStore } from "@/lib/booking-store";
import { moroccoToday, upcomingItems } from "@/lib/ops-digest";
import { listPartners } from "@/lib/partner-store";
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
  if (!admin)
    return jsonError("Session administrateur invalide ou expirée", 401);

  const params =
    request.method === "POST"
      ? new URLSearchParams(await request.text())
      : new URL(request.url).searchParams;
  const now = new Date();
  const today = moroccoToday(now);
  const dates = period(params, today);
  if (!dates) return jsonError("Période invalide", 400);
  const allBookings = await getBookingStore().listForOverview();
  const headers = { "Cache-Control": "private, no-store" };
  if (params.get("view") === "radar") {
    const { rows, ...pagination } = radar(allBookings, params, dates);
    return NextResponse.json(
      {
        ...pagination,
        bookings: rows.map((b) => ({
          ref: b.ref,
          status: b.status,
          clientName: b.client.fullName,
          clientPhone: b.client.phone,
          clientEmail: b.client.email,
          flightNumber: b.client.flightNumber || null,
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
          totalEur: b.quote.totalEur,
          acompteEur: b.paidEur || 0,
          balanceEur: b.quote.balanceEur,
          balanceMad: b.quote.balanceMad,
          hasZeroDeposit: b.quote.hasZeroDeposit,
          depositEur: b.quote.depositEur,
          assignedVendor: b.assignedVendor || null,
          source: source(b),

          createdAt: b.createdAt,
          accessToken: b.accessToken,
        })),
      },
      { headers },
    );
  }
  return NextResponse.json(
    {
      analytics: report(allBookings, dates, now),
      hubs: [...new Set(allBookings.map((b) => b.rental.pickupHub))].sort(),
      upcoming: upcomingItems(allBookings, today, moroccoToday(now, 6)),
      today,
      agencies: (await listPartners()).map((p) => ({
        id: p.id,
        agencyName: p.name,
        cityHub: p.citySlug,
        servedHubs: p.servedHubs,
        preferredLang: p.preferredLang,
        managerName: p.managerName,
        managerPhone: p.whatsappPhone,
        dispatchPhone247: p.whatsappPhone,
        managerEmail: p.email || "",
        status: p.status,
      })),
    },
    { headers },
  );
}

export const POST = GET;
