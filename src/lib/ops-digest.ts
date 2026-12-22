/**
 * Récap opérationnel des réservations à venir : ce qui part aujourd'hui, demain, dans 7 jours,
 * et ce qui manque pour que la remise des clés se passe bien.
 * Partagé par le back-office (vue « À venir ») et par le cron du matin (email admin + récap loueur).
 */
import type { BookingRecord } from "./booking-engine.ts";

export interface ReadinessChecks {
    paid: boolean;
    vendorNotified: boolean;
    flightNumber: boolean;
    licence: boolean;
}

export interface UpcomingItem {
    ref: string;
    kind: "pickup" | "return";
    date: string;
    time: string;
    hub: string;
    hubName: string;
    clientName: string;
    clientPhone: string;
    vehicleName: string;
    flightNumber: string | null;
    balanceMad: number;
    balanceEur: number;
    zeroDeposit: boolean;
    assignedVendor?: BookingRecord["assignedVendor"] | null;
    checks: ReadinessChecks;
    missing: string[];
}

const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca" });
export function moroccoToday(now: Date = new Date(), offsetDays = 0): string {
    const day = calendar.format(now);
    return offsetDays ? new Date(Date.parse(day) + offsetDays * 86_400_000).toISOString().slice(0, 10) : day;
}

const MISSING_LABEL: Record<keyof ReadinessChecks, string> = {
    paid: "acompte non payé",
    vendorNotified: "loueur non prévenu",
    flightNumber: "n° de vol manquant",
    licence: "permis non reçu",
};

export function readiness(record: BookingRecord): { checks: ReadinessChecks; missing: string[] } {
    const types = new Set(record.events.map((e) => e.type));
    const checks: ReadinessChecks = {
        paid: record.status !== "awaiting_payment" && record.status !== "cancelled",
        vendorNotified: Boolean(record.assignedVendor) || types.has("vendor_notified") || types.has("vendor_alerted"),
        flightNumber: Boolean(record.client.flightNumber),
        licence: Boolean(record.kyc?.uploadedAt),
    };
    const missing = (Object.keys(checks) as (keyof ReadinessChecks)[]).filter((k) => !checks[k]).map((k) => MISSING_LABEL[k]);
    return { checks, missing };
}

/** Remises de clés (dossiers payés) et retours (véhicules sortis) entre `from` et `to` inclus. */
export function upcomingItems(records: BookingRecord[], from: string, to: string): UpcomingItem[] {
    const items: UpcomingItem[] = [];
    for (const r of records) {
        const balanceMad = r.assignedVendor?.balanceMad ?? r.quote.balanceMad;
        const balanceEur = r.assignedVendor?.balanceMad !== undefined ? Math.round(balanceMad / 11) : r.quote.balanceEur;
        const base = {
            ref: r.ref,
            hub: r.rental.pickupHub,
            hubName: r.rental.hubName,
            clientName: r.client.fullName,
            clientPhone: r.client.phone,
            vehicleName: r.rental.vehicleName,
            flightNumber: r.client.flightNumber || null,
            balanceMad,
            balanceEur,
            zeroDeposit: r.quote.hasZeroDeposit,
            assignedVendor: r.assignedVendor || null,
            ...readiness(r),
        };
        if (r.status === "confirmed" && r.rental.pickupDate >= from && r.rental.pickupDate <= to) {
            items.push({ ...base, kind: "pickup", date: r.rental.pickupDate, time: r.rental.pickupTime });
        }
        if (r.status === "checked_in" && r.rental.returnDate <= to) {
            // Retours en retard inclus : la voiture n'est toujours pas rentrée.
            items.push({ ...base, kind: "return", date: r.rental.returnDate, time: r.rental.returnTime, missing: [] });
        }
    }
    return items.sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
}

function line(i: UpcomingItem): string {
    const what = i.kind === "pickup" ? "🔑 Remise" : "↩️ Retour";
    const money = i.kind === "pickup" ? ` · solde ${i.balanceMad} MAD · caution ${i.zeroDeposit ? "0 €" : "300 €"}` : "";
    const flight = i.kind === "pickup" ? ` · vol ${i.flightNumber ?? "?"}` : "";
    const partner = i.assignedVendor ? ` · Loueur: ${i.assignedVendor.name}` : " · ⚠️ Non attribué";
    const warn = i.missing.length ? `\n   ⚠️ ${i.missing.join(", ")}` : "";
    return `${what} ${i.time} · ${i.ref} · ${i.clientName} (${i.clientPhone}) · ${i.vehicleName}${flight}${money}${partner}${warn}`;
}

function lineAr(i: UpcomingItem): string {
    const what = i.kind === "pickup" ? "🔑 تسليم" : "↩️ استرجاع";
    const money = i.kind === "pickup" ? ` · كاش ${i.balanceMad} درهم · كوسيون ${i.zeroDeposit ? "0 درهم" : "300 أورو"}` : "";
    const flight = i.kind === "pickup" ? ` · رحلة ${i.flightNumber ?? "غير محدد"}` : "";
    return `${what} ${i.time} (${i.hubName}) · ${i.ref} · ${i.clientName} (${i.clientPhone}) · ${i.vehicleName}${flight}${money}`;
}

export function partnerReminderText(
    items: UpcomingItem[],
    today: string,
    tomorrow: string,
    partnerName: string,
    lang: "fr" | "ar"
): string {
    const first = partnerName.split(" ")[0] || partnerName;
    const todayItems = items.filter((i) => i.date <= today);
    const tomorrowItems = items.filter((i) => i.date === tomorrow);

    if (lang === "ar") {
        const block = (title: string, list: UpcomingItem[]) =>
            list.length ? [`*${title}* (${list.length})`, ...list.map(lineAr)].join("\n") : null;
        return [
            `سلام ${first}، تذكير ببرنامج ZwinCar (${today.split("-").reverse().join("/")}) :`,
            "",
            block("اليوم", todayItems),
            block("غداً", tomorrowItems),
            "",
            "مهم: الالتزام بالوقت واحترام الشروط المتفق عليها (بدون باسبور كضمان). الله يعاونك!",
        ]
            .filter((x): x is string => x !== null)
            .join("\n");
    }

    const blockFr = (title: string, list: UpcomingItem[]) =>
        list.length ? [`*${title}* (${list.length})`, ...list.map((i) => `${i.hubName} — ${line(i)}`)].join("\n") : null;
    return [
        `Salam ${first}, rappel planning ZwinCar (${today.split("-").reverse().join("/")}) :`,
        "",
        blockFr("Aujourd'hui", todayItems),
        blockFr("Demain", tomorrowItems),
        "",
        "Merci d'être à l'heure et de respecter les conditions convenues. Bonne journée !",
    ]
        .filter((x): x is string => x !== null)
        .join("\n");
}

/** Récap texte pour un hub (loueur) ou pour tous les hubs (admin). */
export function digestText(items: UpcomingItem[], today: string, tomorrow: string, scope: string): string {
    const day = (d: string) => items.filter((i) => i.date === d || (d === today && i.date < today));
    const block = (title: string, list: UpcomingItem[]) =>
        list.length ? [`*${title}* (${list.length})`, ...list.map((i) => `${i.hubName} — ${line(i)}`)].join("\n") : `*${title}* : rien`;
    const toFix = items.filter((i) => i.missing.length > 0);
    return [
        `*ZwinCar — récap du ${today.split("-").reverse().join("/")} — ${scope}*`,
        "",
        block("Aujourd'hui", day(today)),
        "",
        block("Demain", day(tomorrow)),
        ...(toFix.length ? ["", `*À régler* : ${toFix.length} dossier(s) incomplet(s)`] : []),
        "",
        "👉 https://zwincar.com/vendor/dashboard",
    ].join("\n");
}
