/**
 * Notifications opérationnelles côté loueur et côté ZwinCar (WhatsApp + email).
 *
 * Toute information qui change ce que le loueur doit faire à l'aéroport (vol, annulation,
 * changement de dates, récap du lendemain) part sur WhatsApp ET par email : le WhatsApp
 * texte libre de Meta n'est délivré que dans la fenêtre de 24 h d'une conversation, l'email
 * garantit la trace.
 */
import type { BookingRecord } from "./booking-engine.ts";
import { sendEmail, type EmailContent } from "./lifecycle.ts";
import { sendWhatsAppDirectText } from "./whatsapp.ts";
import { getActiveVendorsForHub } from "./vendor-store.ts";

export const ZWINCAR_OPS_PHONE = "212720794046";

export function adminAlertEmail(): string {
    return process.env.ADMIN_ALERT_EMAIL || process.env.CONTACT_DESTINATION_EMAIL || "hello@zwincar.com";
}

export type BookingUpdateKind = "flight" | "cancelled" | "modified";

const TITLE: Record<BookingUpdateKind, string> = {
    flight: "✈️ N° DE VOL AJOUTÉ",
    cancelled: "❌ RÉSERVATION ANNULÉE — NE PAS SE DÉPLACER",
    modified: "🔁 RÉSERVATION MODIFIÉE",
};

export function bookingUpdateText(record: BookingRecord, kind: BookingUpdateKind): string {
    const r = record.rental;
    const lines = [
        `*${TITLE[kind]}* — ${record.ref}`,
        ``,
        `🚗 ${r.vehicleName} · ${r.hubName}${r.airportCode ? ` (${r.airportCode})` : ""}`,
        `👤 ${record.client.fullName} · ${record.client.phone}`,
        `📅 ${r.pickupDate} ${r.pickupTime} → ${r.returnDate} ${r.returnTime} (${r.days} j)`,
        `✈️ Vol : ${record.client.flightNumber || "non communiqué"}`,
    ];
    if (kind !== "cancelled") {
        lines.push(`💰 Solde à encaisser : ${record.quote.balanceMad} MAD (~${record.quote.balanceEur} €)`);
        lines.push(`🛡️ Caution : ${record.quote.hasZeroDeposit ? "0 € (Franchise Zéro)" : `${record.quote.depositEur} €`}`);
    }
    lines.push(``, `👉 https://zwincar.com/vendor/dashboard`);
    return lines.join("\n");
}

function asEmail(subject: string, text: string): EmailContent {
    const plain = text.replace(/\*/g, "");
    const html = `<pre style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:14px;line-height:1.6;white-space:pre-wrap;">${plain
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")}</pre>`;
    return { subject, html, text: plain };
}

function isRealEmail(email: string | undefined): email is string {
    return Boolean(email && email.includes("@") && !email.toLowerCase().endsWith(".local"));
}

/** Envoie un message opérationnel au loueur réel du hub (sinon à l'équipe ZwinCar) et copie l'admin par email. */
export async function notifyHubOps(
    hubSlug: string,
    subject: string,
    text: string,
    { copyAdmin = true }: { copyAdmin?: boolean } = {}
): Promise<{ whatsapp: boolean; emails: number }> {
    const vendors = getActiveVendorsForHub(hubSlug);
    const phone = vendors[0]?.managerPhone || process.env.WHATSAPP_VENDOR_ALERT_PHONE || ZWINCAR_OPS_PHONE;
    const wa = await sendWhatsAppDirectText({ toPhone: phone, message: text });

    const recipients = [
        ...new Set([
            ...vendors.map((v) => v.managerEmail).filter(isRealEmail),
            ...(copyAdmin ? [adminAlertEmail()] : []),
        ]),
    ];
    let emails = 0;
    for (const to of recipients) {
        const res = await sendEmail(to, asEmail(subject, text));
        if (res.success) emails += 1;
    }
    return { whatsapp: wa.success, emails };
}

export async function notifyVendorBookingUpdate(record: BookingRecord, kind: BookingUpdateKind) {
    const subject = `[ZwinCar] ${TITLE[kind].replace(/^[^A-Z]+/, "")} • ${record.ref} (${record.rental.hubName})`;
    const text = bookingUpdateText(record, kind);
    if (record.assignedVendor) {
        const wa = record.assignedVendor.phone
            ? await sendWhatsAppDirectText({ toPhone: record.assignedVendor.phone, message: text })
            : { success: false };
        const recipients = [
            ...new Set([
                ...(isRealEmail(record.assignedVendor.email) ? [record.assignedVendor.email] : []),
                adminAlertEmail(),
            ]),
        ];
        let emails = 0;
        for (const to of recipients) {
            const res = await sendEmail(to, asEmail(subject, text));
            if (res.success) emails += 1;
        }
        return { whatsapp: wa.success, emails };
    }
    return notifyHubOps(record.rental.pickupHub, subject, text);
}
