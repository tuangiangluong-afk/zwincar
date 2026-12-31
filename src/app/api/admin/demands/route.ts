import { NextResponse } from "next/server";
import { extractAdminToken, getAdminFromToken } from "@/lib/admin-auth";
import { getBookingStore } from "@/lib/booking-store";
import { getAllWhatsAppThreadsPersistent } from "@/lib/whatsapp-chat-store";
import { listContactMessages } from "@/lib/contact-store";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface UnifiedDemandItem {
    id: string;
    channel: "whatsapp" | "booking" | "email";
    clientName: string;
    phone: string;
    email?: string;
    summary: string;
    status: string;
    bookingRef?: string;
    hub?: string;
    dates?: string;
    needsReply: boolean;
    unreadCount: number;
    updatedAt: string;
    assignedVendorName?: string | null;
}

export async function GET(request: Request) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:demands:${ip}`, 60, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const token = extractAdminToken(request);
    if (!token || !getAdminFromToken(token)) {
        return jsonError("Session administrateur invalide ou expirée", 401);
    }

    const [waResult, bookings, contacts] = await Promise.all([
        getAllWhatsAppThreadsPersistent().catch(() => ({ threads: [], source: "memory" as const })),
        getBookingStore().list().catch(() => []),
        listContactMessages(100).catch(() => []),
    ]);
    const threads = waResult.threads;

    const items: UnifiedDemandItem[] = [];

    // 1. WhatsApp threads
    for (const t of threads) {
        const lastMsg = t.messages?.[t.messages.length - 1];
        const needsReply = Boolean(lastMsg && lastMsg.sender === "customer");
        const linkedBooking = bookings.find(
            (b) =>
                b.client.phone &&
                b.client.phone.replace(/\D/g, "") &&
                b.client.phone.replace(/\D/g, "") === t.phone.replace(/\D/g, "")
        );
        items.push({
            id: `wa:${t.phone}`,
            channel: "whatsapp",
            clientName: t.customerName || linkedBooking?.client.fullName || t.phone,
            phone: t.phone,
            email: linkedBooking?.client.email,
            summary: lastMsg?.text || t.lastMessage || "(message vide)",
            status: linkedBooking ? linkedBooking.status : needsReply ? "to_reply" : "replied",
            bookingRef: linkedBooking?.ref,
            hub: linkedBooking?.rental.pickupHub,
            dates: linkedBooking
                ? `${linkedBooking.rental.pickupDate} → ${linkedBooking.rental.returnDate}`
                : undefined,
            needsReply,
            unreadCount: t.unreadCount || 0,
            updatedAt: t.lastMessageAt || new Date(0).toISOString(),
            assignedVendorName: linkedBooking?.assignedVendor?.name || null,
        });
    }

    // 2. Bookings (awaiting payment, confirmed, checked_in — especially unassigned or email-only)
    const waPhones = new Set(threads.map((t) => t.phone.replace(/\D/g, "")));
    for (const b of bookings) {
        const digits = (b.client.phone || "").replace(/\D/g, "");
        const alreadyInWa = digits && waPhones.has(digits);
        if (alreadyInWa && b.status !== "awaiting_payment" && b.assignedVendor) continue;
        items.push({
            id: `bk:${b.ref}`,
            channel: "booking",
            clientName: b.client.fullName,
            phone: b.client.phone || "",
            email: b.client.email,
            summary: `${b.rental.vehicleName} · ${b.rental.hubName} (${b.rental.days} j) · ${b.quote.totalEur} €`,
            status: b.status,
            bookingRef: b.ref,
            hub: b.rental.pickupHub,
            dates: `${b.rental.pickupDate} → ${b.rental.returnDate}`,
            needsReply: b.status === "awaiting_payment" || (!b.assignedVendor && b.status === "confirmed"),
            unreadCount: 0,
            updatedAt: b.updatedAt || b.createdAt,
            assignedVendorName: b.assignedVendor?.name || null,
        });
    }

    // 3. Contact form emails (`contact_messages`)
    for (const c of contacts) {
        if (c.status === "archived") continue;
        items.push({
            id: `em:${c.id}`,
            channel: "email",
            clientName: c.name,
            phone: c.phone || "",
            email: c.email,
            summary: `${c.subject ? `[${c.subject}] ` : ""}${c.message}`,
            status: c.status,
            hub: c.city || undefined,
            needsReply: c.status === "new",
            unreadCount: c.status === "new" ? 1 : 0,
            updatedAt: c.createdAt,
            assignedVendorName: null,
        });
    }

    items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    return NextResponse.json({
        demands: items,
        stats: {
            total: items.length,
            needsReply: items.filter((i) => i.needsReply).length,
            whatsappCount: items.filter((i) => i.channel === "whatsapp").length,
            emailCount: items.filter((i) => i.channel === "email").length,
            unassignedBookings: bookings.filter((b) => b.status === "confirmed" && !b.assignedVendor).length,
        },
    });
}
