import { NextResponse } from "next/server";
import { getBookingStore } from "@/lib/booking-store";
import { digestText, moroccoToday, partnerReminderText, upcomingItems, type UpcomingItem } from "@/lib/ops-digest";
import { adminAlertEmail } from "@/lib/vendor-notify";
import { sendEmail } from "@/lib/lifecycle";
import { sendWhatsAppDirectText } from "@/lib/whatsapp";
import { buildPartnerWhatsAppUrl } from "@/lib/vendor-dispatch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isRealEmail(email: string | undefined): email is string {
    return Boolean(email && email.includes("@") && !email.toLowerCase().endsWith(".local"));
}

/**
 * Récap du matin (Vercel Cron « 0 7 * * * » = 8 h au Maroc).
 * - Chaque partenaire attribué reçoit UNIQUEMENT ses remises & retours du jour et de demain,
 *   dans sa langue (FR ou AR), avec son solde cash négocié, par email + WhatsApp.
 * - L'admin reçoit le récap complet + des liens 1-clic WhatsApp par partenaire attribué.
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

    // Rien aujourd'hui ni demain : on n'envoie aucun email de spam.
    if (items.length === 0) {
        return NextResponse.json(
            { ok: true, today, items: 0, skipped: "no_upcoming_items" },
            { headers: { "Cache-Control": "no-store" } }
        );
    }

    // Groupement par partenaire attribué (zéro fuite entre partenaires d'un même hub)
    const byPartner = new Map<
        string,
        {
            id: string;
            name: string;
            phone: string;
            email?: string;
            lang: "fr" | "ar";
            items: UpcomingItem[];
        }
    >();

    for (const item of items) {
        if (!item.assignedVendor) continue;
        const p = item.assignedVendor;
        const entry = byPartner.get(p.id) || {
            id: p.id,
            name: p.name,
            phone: p.phone,
            email: p.email,
            lang: p.lang,
            items: [],
        };
        entry.items.push(item);
        byPartner.set(p.id, entry);
    }

    const partners: Array<{ partner: string; lang: "fr" | "ar"; items: number; whatsapp: boolean; email: boolean }> = [];
    const quickLinksHtml: string[] = [];

    for (const p of byPartner.values()) {
        const msg = partnerReminderText(p.items, today, tomorrow, p.name, p.lang);
        const waUrl = p.phone ? buildPartnerWhatsAppUrl(p.phone, msg) : null;
        if (waUrl) {
            quickLinksHtml.push(
                `<a href="${waUrl}" style="display:inline-block;margin:4px 8px 4px 0;padding:8px 14px;background:#25D366;color:#fff;border-radius:8px;text-decoration:none;font-weight:700;font-size:13px;">Rappel WhatsApp → ${p.name} (${p.lang.toUpperCase()}, ${p.items.length})</a>`
            );
        }

        let emailOk = false;
        if (isRealEmail(p.email)) {
            const subject =
                p.lang === "ar"
                    ? `[ZwinCar] برنامج اليوم والغد (${today})`
                    : `[ZwinCar] Votre planning du ${today} et demain`;
            const plain = msg.replace(/\*/g, "");
            const res = await sendEmail(p.email, {
                subject,
                html: `<pre dir="${p.lang === "ar" ? "rtl" : "ltr"}" style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:14px;line-height:1.6;white-space:pre-wrap;">${plain.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`,
                text: plain,
            });
            emailOk = res.success;
        }

        let waOk = false;
        if (p.phone) {
            const wa = await sendWhatsAppDirectText({ toPhone: p.phone, message: msg });
            waOk = Boolean(wa.success && !wa.simulated);
        }

        partners.push({ partner: p.name, lang: p.lang, items: p.items.length, whatsapp: waOk, email: emailOk });
    }

    const text = digestText(items, today, tomorrow, "tous les hubs");
    const plainAdmin = text.replace(/\*/g, "");
    const linksBlock = quickLinksHtml.length
        ? `<div style="margin-top:16px;padding-top:12px;border-top:1px solid #e2e8f0;">${quickLinksHtml.join("")}</div>`
        : "";
    const admin = await sendEmail(adminAlertEmail(), {
        subject: `[ZwinCar] Récap du ${today} : ${items.filter((i) => i.kind === "pickup").length} remise(s), ${items.filter((i) => i.kind === "return").length} retour(s)`,
        html: `<pre style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:14px;line-height:1.6;white-space:pre-wrap;">${plainAdmin.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>${linksBlock}`,
        text: plainAdmin,
    });

    return NextResponse.json(
        { ok: true, today, items: items.length, admin: admin.success, partners },
        { headers: { "Cache-Control": "no-store" } }
    );
}
