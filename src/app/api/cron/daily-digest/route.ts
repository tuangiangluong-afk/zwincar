import { NextResponse } from "next/server";
import { getBookingStore } from "@/lib/booking-store";
import { digestText, moroccoToday, upcomingItems } from "@/lib/ops-digest";
import { adminAlertEmail, notifyHubOps } from "@/lib/vendor-notify";
import { sendEmail } from "@/lib/lifecycle";
import { getActiveVendorsForHub } from "@/lib/vendor-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Récap du matin (Vercel Cron « 0 7 * * * » = 8 h au Maroc).
 * - Admin : email avec les remises et retours d'aujourd'hui et de demain, et ce qui manque.
 * - Loueurs réels : WhatsApp + email avec leur planning d'aujourd'hui et de demain (rien s'ils n'ont rien).
 * Protection identique au cron du cycle de vie : `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: Request) {
    const secret = process.env.CRON_SECRET;
    if (secret) {
        if (request.headers.get("authorization") !== `Bearer ${secret}`) {
            return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
        }
    } else if (process.env.NODE_ENV === "production") {
        return NextResponse.json({ error: "CRON_SECRET non configuré" }, { status: 500 });
    }

    const now = new Date();
    const today = moroccoToday(now);
    const tomorrow = moroccoToday(now, 1);
    const records = await getBookingStore().list({ status: ["confirmed", "checked_in"] });
    const items = upcomingItems(records, "0000-01-01", tomorrow).filter((i) => i.kind === "return" || i.date >= today);

    const text = digestText(items, today, tomorrow, "tous les hubs");
    const admin = await sendEmail(adminAlertEmail(), {
        subject: `[ZwinCar] Récap du ${today} : ${items.filter((i) => i.kind === "pickup").length} remise(s), ${items.filter((i) => i.kind === "return").length} retour(s)`,
        html: `<pre style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:14px;line-height:1.6;white-space:pre-wrap;">${text.replace(/\*/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`,
        text: text.replace(/\*/g, ""),
    });

    const vendors: Array<{ hub: string; items: number; whatsapp: boolean; emails: number }> = [];
    for (const hub of [...new Set(items.map((i) => i.hub))]) {
        if (getActiveVendorsForHub(hub).length === 0) continue; // hub sans loueur réel : l'admin a déjà le récap
        const hubItems = items.filter((i) => i.hub === hub);
        const result = await notifyHubOps(hub, `[ZwinCar] Votre planning du ${today}`, digestText(hubItems, today, tomorrow, hubItems[0].hubName), {
            copyAdmin: false,
        });
        vendors.push({ hub, items: hubItems.length, ...result });
    }

    return NextResponse.json({ ok: true, today, items: items.length, admin: admin.success, vendors }, { headers: { "Cache-Control": "no-store" } });
}
