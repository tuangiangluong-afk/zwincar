/**
 * ZwinCar — Moteur de réservation (source de vérité unique).
 *
 * Ce module est 100 % pur : aucune dépendance, aucun accès réseau, aucune I/O.
 * Il est utilisé par les routes API (autorité serveur) ET par la suite de tests
 * (`node --test`), ce qui garantit que le prix affiché, le prix facturé et le
 * prix remboursé sortent exactement de la même fonction.
 *
 * Règles produit encodées ici :
 *  - tarification saisonnière + remise longue durée + options + frais
 *  - acompte en ligne 20 %, solde au comptoir, caution (franchise zéro => 0 €)
 *  - politique d'annulation par paliers (48h / 24h / no-show)
 *  - modification de dates (recalcul d'acompte + frais admin)
 *  - machine à états du dossier (impossible de check-out un dossier non check-in)
 *  - validation check-in (âge, permis, photos, carburant, contrat)
 *  - clôture check-out (carburant, retard, dommages ; kilométrage illimité) et restitution de caution
 *  - planification des emails du cycle de vie (J-7, J-1, J0, J+1, J+30)
 */

export type Currency = "EUR" | "MAD";
export type Locale = "fr" | "en" | "es" | "nl";
export type Transmission = "Manuelle" | "Automatique";
export type FuelLevel = "0" | "1/4" | "1/2" | "3/4" | "1";

export type BookingStatus =
    | "awaiting_payment"
    | "confirmed"
    | "checked_in"
    | "checked_out"
    | "completed"
    | "cancelled"
    | "no_show"
    | "expired";

/** Taux de conversion commercial fixe (aligné sur l'affichage du site). */
export const MAD_PER_EUR = 11;
/** Part réglée en ligne à la réservation. */
export const ACOMPTE_RATE = 0.2;
/** Caution standard quand la formule Franchise Zéro n'est pas souscrite. */
export const DEFAULT_STANDARD_DEPOSIT_EUR = 300;
/** Tolérance de retard sans pénalité. */
export const GRACE_MINUTES = 59;
/** Kilométrage illimité (norme au Maroc, annoncé sur le site et dans les CGV) : aucun km n'est facturé au retour. */
export const UNLIMITED_MILEAGE = true;
/** Coût de référence d'un plein complet (45 L). */
export const FUEL_REFILL_EUR = 60;
/** Frais de dossier pour une modification à moins de 48h. */
export const LATE_CHANGE_FEE_EUR = 25;
/** Supplément jeune conducteur (moins de 25 ans). */
export const YOUNG_DRIVER_FEE_EUR = 8;
/** Supplément retour dans un autre hub. */
export const CROSS_HUB_FEE_EUR = 25;
/** Durée maximale d'une location en ligne. */
export const MAX_RENTAL_DAYS = 90;
/** Seuil de gratuité d'annulation. */
export const FREE_CANCEL_HOURS = 48;
/** Seuil de remboursement partiel. */
export const PARTIAL_CANCEL_HOURS = 24;

// ---------------------------------------------------------------------------
// Catalogue d'options (doit rester aligné avec UPSELL_OPTIONS de morocco-data)
// ---------------------------------------------------------------------------

export interface UpsellDefinition {
    id: string;
    label: string;
    priceEur: number;
    priceMad: number;
    type: "per_day" | "fixed";
}

export const UPSELLS: UpsellDefinition[] = [
    { id: "franchise-zero", label: "Franchise Zéro (Zéro Caution)", priceEur: 10, priceMad: 110, type: "per_day" },
    { id: "esim-maroc", label: "eSIM Maroc 20 Go 5G", priceEur: 19, priceMad: 210, type: "fixed" },
    { id: "badge-jawaz", label: "Pass Télépéage Jawaz", priceEur: 7, priceMad: 75, type: "fixed" },
    { id: "siege-bebe", label: "Siège Enfant / Rehausseur ISOFIX", priceEur: 4, priceMad: 45, type: "per_day" },
    { id: "conducteur-additionnel", label: "2ème Conducteur Enregistré", priceEur: 0, priceMad: 0, type: "fixed" },
    { id: "restitution-flexible", label: "Restitution Flexible (+3h)", priceEur: 15, priceMad: 165, type: "fixed" },
];

export const UPSELL_IDS = UPSELLS.map((u) => u.id);

export interface VehicleRate {
    id: string;
    name: string;
    dailyPriceEur: number;
    dailyPriceMad: number;
    transmission: Transmission;
    seats: number;
    standardDepositEur?: number;
}

// ---------------------------------------------------------------------------
// Utilitaires déterministes
// ---------------------------------------------------------------------------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidIsoDate(value: unknown): value is string {
    if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
    const [y, m, d] = value.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidTime(value: unknown): value is string {
    return typeof value === "string" && TIME.test(value);
}

/** Convertit date + heure locales Maroc en timestamp UTC stable (pas de DST surprise). */
export function toUtcMs(date: string, time: string): number {
    const [y, m, d] = date.split("-").map(Number);
    const [hh, mm] = time.split(":").map(Number);
    return Date.UTC(y, m - 1, d, hh, mm, 0, 0);
}

/** Nombre de jours facturés : toute tranche de 24h commencée est due, minimum 1. */
export function rentalDays(pickupDate: string, pickupTime: string, returnDate: string, returnTime: string): number {
    const start = toUtcMs(pickupDate, pickupTime);
    const end = toUtcMs(returnDate, returnTime);
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
        throw new Error("Dates de location invalides");
    }
    if (end <= start) {
        throw new Error("La date de restitution doit être postérieure à la prise en charge");
    }
    return Math.max(1, Math.ceil((end - start) / 86_400_000));
}

export interface SeasonRule {
    months: number[];
    multiplier: number;
    label: string;
}

/** Haute saison : juillet-août, fêtes de fin d'année, printemps. */
export const SEASONS: SeasonRule[] = [
    { months: [7, 8], multiplier: 1.35, label: "Haute saison (été)" },
    { months: [12], multiplier: 1.25, label: "Fêtes de fin d'année" },
    { months: [4], multiplier: 1.15, label: "Vacances de printemps" },
    { months: [5, 10], multiplier: 1.1, label: "Moyenne saison" },
];

export function seasonFor(pickupDate: string): SeasonRule {
    const month = Number(pickupDate.slice(5, 7));
    return (
        SEASONS.find((season) => season.months.includes(month)) ?? {
            months: [],
            multiplier: 1,
            label: "Saison standard",
        }
    );
}

export function getSeasonLabel(season: SeasonRule, locale: string = "fr"): string {
    if (season.multiplier === 1) {
        if (locale === "en") return "Standard Season";
        if (locale === "es") return "Temporada Estándar";
        if (locale === "nl") return "Standaard Seizoen";
        return "Saison standard";
    }
    if (season.months.includes(7) || season.months.includes(8)) {
        if (locale === "en") return "High Season (Summer)";
        if (locale === "es") return "Temporada Alta (Verano)";
        if (locale === "nl") return "Hoogseizoen (Zomer)";
        return "Haute saison (été)";
    }
    if (season.months.includes(12)) {
        if (locale === "en") return "Year-End Holidays";
        if (locale === "es") return "Fiestas de Fin de Año";
        if (locale === "nl") return "Feestdagen";
        return "Fêtes de fin d'année";
    }
    if (season.months.includes(4)) {
        if (locale === "en") return "Spring Holidays";
        if (locale === "es") return "Vacaciones de Primavera";
        if (locale === "nl") return "Voorjaarsvakantie";
        return "Vacances de printemps";
    }
    if (season.months.includes(5) || season.months.includes(10)) {
        if (locale === "en") return "Mid Season";
        if (locale === "es") return "Temporada Media";
        if (locale === "nl") return "Tussenseizoen";
        return "Moyenne saison";
    }
    if (season.months.includes(1) || season.months.includes(2)) {
        if (locale === "en") return "Low Season";
        if (locale === "es") return "Temporada Baja";
        if (locale === "nl") return "Laagseizoen";
        return "Basse saison";
    }
    return season.label;
}

/** Remise longue durée maîtrisée (protège la marge partenaire). */
export function longStayDiscount(days: number): number {
    if (days >= 28) return 0.12;
    if (days >= 21) return 0.1;
    if (days >= 14) return 0.08;
    if (days >= 7) return 0.05;
    return 0;
}

export function roundEur(value: number): number {
    return Math.round(value);
}

// ---------------------------------------------------------------------------
// Devis
// ---------------------------------------------------------------------------

export interface QuoteRequest {
    vehicle: VehicleRate;
    pickupDate: string;
    pickupTime: string;
    returnDate: string;
    returnTime: string;
    pickupHub: string;
    returnHub?: string;
    upsells?: string[];
    driverAge?: number;
    currency?: Currency;
}

export type QuoteLineKind = "base" | "season" | "discount" | "upsell" | "fee";

export interface QuoteLine {
    id: string;
    label: string;
    kind: QuoteLineKind;
    amountEur: number;
    amountMad: number;
}

export interface Quote {
    currency: Currency;
    days: number;
    dailyRateEur: number;
    dailyRateMad: number;
    seasonLabel: string;
    seasonMultiplier: number;
    discountRate: number;
    lines: QuoteLine[];
    baseEur: number;
    baseMad: number;
    extrasEur: number;
    extrasMad: number;
    totalEur: number;
    totalMad: number;
    acompteEur: number;
    acompteMad: number;
    balanceEur: number;
    balanceMad: number;
    depositEur: number;
    depositMad: number;
    hasZeroDeposit: boolean;
    youngDriver: boolean;
    crossHub: boolean;
    upsells: string[];
}

export function quoteBooking(request: QuoteRequest): Quote {
    const {
        vehicle,
        pickupDate,
        pickupTime,
        returnDate,
        returnTime,
        pickupHub,
        returnHub,
        driverAge,
    } = request;

    if (!vehicle || typeof vehicle.dailyPriceEur !== "number" || vehicle.dailyPriceEur <= 0) {
        throw new Error("Véhicule invalide");
    }
    if (!isValidIsoDate(pickupDate) || !isValidIsoDate(returnDate)) {
        throw new Error("Dates invalides");
    }
    if (!isValidTime(pickupTime) || !isValidTime(returnTime)) {
        throw new Error("Heures invalides");
    }

    const days = rentalDays(pickupDate, pickupTime, returnDate, returnTime);
    if (days > MAX_RENTAL_DAYS) {
        throw new Error(`Location limitée à ${MAX_RENTAL_DAYS} jours`);
    }

    const upsells = Array.from(new Set((request.upsells ?? []).filter((id) => UPSELL_IDS.includes(id))));
    const season = seasonFor(pickupDate);
    const discountRate = longStayDiscount(days);
    const crossHub = Boolean(returnHub && pickupHub && returnHub !== pickupHub);
    const youngDriver = typeof driverAge === "number" && driverAge > 0 && driverAge < 25;
    const hasZeroDeposit = upsells.includes("franchise-zero");

    const baseEur = vehicle.dailyPriceEur * days;
    const baseMad = vehicle.dailyPriceMad * days;

    const seasonEur = Math.round(baseEur * (season.multiplier - 1));
    const seasonMad = Math.round(baseMad * (season.multiplier - 1));

    const discountEur = -Math.round((baseEur + seasonEur) * discountRate);
    const discountMad = -Math.round((baseMad + seasonMad) * discountRate);

    const lines: QuoteLine[] = [
        {
            id: "base",
            label: `${vehicle.name} — ${days} jour${days > 1 ? "s" : ""}`,
            kind: "base",
            amountEur: baseEur,
            amountMad: baseMad,
        },
    ];

    if (seasonEur !== 0 || seasonMad !== 0) {
        lines.push({
            id: "season",
            label: season.label,
            kind: "season",
            amountEur: seasonEur,
            amountMad: seasonMad,
        });
    }

    if (discountRate > 0) {
        lines.push({
            id: "discount",
            label: `Remise longue durée −${Math.round(discountRate * 100)} %`,
            kind: "discount",
            amountEur: discountEur,
            amountMad: discountMad,
        });
    }

    let extrasEur = 0;
    let extrasMad = 0;

    for (const id of upsells) {
        const definition = UPSELLS.find((u) => u.id === id)!;
        const amountEur = definition.type === "per_day" ? definition.priceEur * days : definition.priceEur;
        const amountMad = definition.type === "per_day" ? definition.priceMad * days : definition.priceMad;
        extrasEur += amountEur;
        extrasMad += amountMad;
        lines.push({
            id: `upsell:${id}`,
            label: definition.label,
            kind: "upsell",
            amountEur,
            amountMad,
        });
    }

    if (youngDriver) {
        const amountEur = YOUNG_DRIVER_FEE_EUR * days;
        const amountMad = roundEur(YOUNG_DRIVER_FEE_EUR * MAD_PER_EUR) * days;
        extrasEur += amountEur;
        extrasMad += amountMad;
        lines.push({
            id: "fee:young-driver",
            label: "Supplément jeune conducteur (moins de 25 ans)",
            kind: "fee",
            amountEur,
            amountMad,
        });
    }

    if (crossHub) {
        const amountEur = CROSS_HUB_FEE_EUR;
        const amountMad = roundEur(CROSS_HUB_FEE_EUR * MAD_PER_EUR);
        extrasEur += amountEur;
        extrasMad += amountMad;
        lines.push({
            id: "fee:cross-hub",
            label: "Restitution dans une autre ville",
            kind: "fee",
            amountEur,
            amountMad,
        });
    }

    const totalEur = Math.max(0, roundEur(baseEur + seasonEur + discountEur + extrasEur));
    const totalMad = Math.max(0, roundEur(baseMad + seasonMad + discountMad + extrasMad));

    const acompteEur = Math.max(1, roundEur(totalEur * ACOMPTE_RATE));
    const acompteMad = Math.max(1, roundEur(totalMad * ACOMPTE_RATE));

    const depositEur = hasZeroDeposit ? 0 : vehicle.standardDepositEur ?? DEFAULT_STANDARD_DEPOSIT_EUR;

    return {
        currency: request.currency ?? "EUR",
        days,
        dailyRateEur: vehicle.dailyPriceEur,
        dailyRateMad: vehicle.dailyPriceMad,
        seasonLabel: season.label,
        seasonMultiplier: season.multiplier,
        discountRate,
        lines,
        baseEur,
        baseMad,
        extrasEur,
        extrasMad,
        totalEur,
        totalMad,
        acompteEur,
        acompteMad,
        balanceEur: Math.max(0, totalEur - acompteEur),
        balanceMad: Math.max(0, totalMad - acompteMad),
        depositEur,
        depositMad: roundEur(depositEur * MAD_PER_EUR),
        hasZeroDeposit,
        youngDriver,
        crossHub,
        upsells,
    };
}

export function quoteLineTotal(lines: QuoteLine[], key: "amountEur" | "amountMad"): number {
    return lines.reduce((sum, line) => sum + line[key], 0);
}

// ---------------------------------------------------------------------------
// Machine à états
// ---------------------------------------------------------------------------

export const ALLOWED_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
    awaiting_payment: ["confirmed", "cancelled", "expired"],
    confirmed: ["checked_in", "cancelled", "no_show"],
    checked_in: ["checked_out", "completed"],
    checked_out: ["completed"],
    completed: [],
    cancelled: [],
    no_show: [],
    expired: [],
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
    return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: BookingStatus, to: BookingStatus): void {
    if (!canTransition(from, to)) {
        throw new Error(`Transition interdite: ${from} → ${to}`);
    }
}

export function isTerminal(status: BookingStatus): boolean {
    return ALLOWED_TRANSITIONS[status].length === 0;
}

/** Une réservation peut être annulée par le client jusqu'à la remise des clés. */
export function isCancellable(status: BookingStatus): boolean {
    return status === "awaiting_payment" || status === "confirmed";
}

/** Une modification de dates n'est possible qu'avant le check-in. */
export function isModifiable(status: BookingStatus): boolean {
    return status === "awaiting_payment" || status === "confirmed";
}

// ---------------------------------------------------------------------------
// Annulation
// ---------------------------------------------------------------------------

export type CancellationTier = "free" | "partial" | "late" | "no_show" | "not_allowed";

export interface CancellationPolicy {
    allowed: boolean;
    tier: CancellationTier;
    hoursBeforePickup: number;
    refundRate: number;
    paidEur: number;
    /** Part encaissée en ligne mais due au partenaire (ex: loyer 100 % Stripe). Déduite des acomptes/marge dans /admin. */
    partnerOwedEur?: number;
    refundEur: number;
    refundMad: number;
    retainedEur: number;
    /** Avoir commercial 12 mois proposé quand aucun remboursement n'est dû. */
    creditNoteEur: number;
    message: string;
}

export function cancellationPolicy(booking: BookingRecord, now: Date = new Date()): CancellationPolicy {
    const paidEur = Math.max(0, roundEur(booking.paidEur));
    const empty: CancellationPolicy = {
        allowed: false,
        tier: "not_allowed",
        hoursBeforePickup: 0,
        refundRate: 0,
        paidEur,
        refundEur: 0,
        refundMad: 0,
        retainedEur: 0,
        creditNoteEur: 0,
        message: "Ce dossier ne peut plus être annulé en ligne.",
    };

    if (!isCancellable(booking.status)) return empty;

    const hoursBeforePickup =
        (toUtcMs(booking.rental.pickupDate, booking.rental.pickupTime) - now.getTime()) / 3_600_000;

    if (hoursBeforePickup <= 0) {
        return {
            ...empty,
            allowed: true,
            tier: "no_show",
            hoursBeforePickup: Math.round(hoursBeforePickup * 100) / 100,
            retainedEur: paidEur,
            message: "La prise en charge est dépassée : l'acompte est conservé (no-show).",
        };
    }

    if (hoursBeforePickup >= FREE_CANCEL_HOURS) {
        return {
            allowed: true,
            tier: "free",
            hoursBeforePickup: Math.round(hoursBeforePickup * 100) / 100,
            refundRate: 1,
            paidEur,
            refundEur: paidEur,
            refundMad: roundEur(paidEur * MAD_PER_EUR),
            retainedEur: 0,
            creditNoteEur: paidEur,
            message: "Annulation gratuite : acompte remboursé en totalité sur votre carte (5 à 10 jours ouvrés selon votre banque).",
        };
    }

    if (hoursBeforePickup >= PARTIAL_CANCEL_HOURS) {
        const refundEur = roundEur(paidEur * 0.5);
        return {
            allowed: true,
            tier: "partial",
            hoursBeforePickup: Math.round(hoursBeforePickup * 100) / 100,
            refundRate: 0.5,
            paidEur,
            refundEur,
            refundMad: roundEur(refundEur * MAD_PER_EUR),
            retainedEur: paidEur - refundEur,
            creditNoteEur: paidEur,
            message: "Annulation à moins de 48h : 50 % de l'acompte est remboursé.",
        };
    }

    return {
        allowed: true,
        tier: "late",
        hoursBeforePickup: Math.round(hoursBeforePickup * 100) / 100,
        refundRate: 0,
        paidEur,
        refundEur: 0,
        refundMad: 0,
        retainedEur: paidEur,
        creditNoteEur: paidEur,
        message:
            "Annulation à moins de 24h : l'acompte n'est pas remboursé, mais un avoir de 100 % valable 12 mois est émis.",
    };
}

// ---------------------------------------------------------------------------
// Modification de dates / options
// ---------------------------------------------------------------------------

export interface ModificationInput {
    pickupDate: string;
    pickupTime: string;
    returnDate: string;
    returnTime: string;
    returnHub?: string;
    upsells?: string[];
    driverAge?: number;
}

export interface ModificationResult {
    allowed: boolean;
    reason?: string;
    quote?: Quote;
    adminFeeEur: number;
    adminFeeMad: number;
    amountToPayNowEur: number;
    amountToPayNowMad: number;
    refundDueEur: number;
    refundDueMad: number;
    newAcompteEur: number;
    newBalanceEur: number;
    deltaTotalEur: number;
    message: string;
}

export function modificationPolicy(
    booking: BookingRecord,
    modification: ModificationInput,
    vehicle: VehicleRate,
    pickupHub: string,
    now: Date = new Date()
): ModificationResult {
    const refused = (reason: string): ModificationResult => ({
        allowed: false,
        reason,
        adminFeeEur: 0,
        adminFeeMad: 0,
        amountToPayNowEur: 0,
        amountToPayNowMad: 0,
        refundDueEur: 0,
        refundDueMad: 0,
        newAcompteEur: 0,
        newBalanceEur: 0,
        deltaTotalEur: 0,
        message: reason,
    });

    if (!isModifiable(booking.status)) {
        return refused("Les dates ne peuvent plus être modifiées après la remise des clés.");
    }

    if (!isValidIsoDate(modification.pickupDate) || !isValidIsoDate(modification.returnDate)) {
        return refused("Dates invalides.");
    }

    const pickupAt = toUtcMs(modification.pickupDate, modification.pickupTime);
    if (pickupAt <= now.getTime()) {
        return refused("La nouvelle prise en charge doit être dans le futur.");
    }

    let quote: Quote;
    try {
        quote = quoteBooking({
            vehicle,
            pickupDate: modification.pickupDate,
            pickupTime: modification.pickupTime,
            returnDate: modification.returnDate,
            returnTime: modification.returnTime,
            pickupHub,
            returnHub: modification.returnHub,
            upsells: modification.upsells,
            driverAge: modification.driverAge,
        });
    } catch (error) {
        return refused(error instanceof Error ? error.message : "Devis impossible.");
    }

    const hoursBeforePickup =
        (toUtcMs(booking.rental.pickupDate, booking.rental.pickupTime) - now.getTime()) / 3_600_000;
    const adminFeeEur = hoursBeforePickup < FREE_CANCEL_HOURS ? LATE_CHANGE_FEE_EUR : 0;
    const adminFeeMad = roundEur(adminFeeEur * MAD_PER_EUR);

    const newAcompteEur = quote.acompteEur;
    const newBalanceEur = quote.balanceEur;
    const acompteDelta = newAcompteEur - roundEur(booking.paidEur);

    const amountToPayNowEur = Math.max(0, acompteDelta) + adminFeeEur;
    const refundDueEur = Math.max(0, Math.min(-acompteDelta, roundEur(booking.paidEur)) - adminFeeEur);

    const totalDelta = quote.totalEur - roundEur(booking.paidEur / ACOMPTE_RATE);

    return {
        allowed: true,
        quote,
        adminFeeEur,
        adminFeeMad,
        amountToPayNowEur,
        amountToPayNowMad: roundEur(amountToPayNowEur * MAD_PER_EUR),
        refundDueEur,
        refundDueMad: roundEur(refundDueEur * MAD_PER_EUR),
        newAcompteEur,
        newBalanceEur,
        deltaTotalEur: totalDelta,
        message:
            adminFeeEur > 0
                ? `Modification enregistrée avec frais de dossier de ${LATE_CHANGE_FEE_EUR} €.`
                : "Modification gratuite enregistrée.",
    };
}

// ---------------------------------------------------------------------------
// Check-in (remise des clés)
// ---------------------------------------------------------------------------

export interface CheckInInput {
    driverAge: number;
    licenseIssuedAt: string;
    fuelLevel: FuelLevel;
    mileageKm: number;
    photos: number;
    contractSigned: boolean;
    balanceCollected: boolean;
}

export interface CheckInIssue {
    code: string;
    message: string;
}

export interface CheckInResult {
    ok: boolean;
    issues: CheckInIssue[];
    depositRequiredEur: number;
    zeroDeposit: boolean;
}

const FUEL_FRACTION: Record<FuelLevel, number> = { "0": 0, "1/4": 0.25, "1/2": 0.5, "3/4": 0.75, "1": 1 };

export function validateCheckIn(input: CheckInInput, quote: Quote, pickupDate: string): CheckInResult {
    const issues: CheckInIssue[] = [];

    if (!Number.isFinite(input.driverAge) || input.driverAge < 21) {
        issues.push({ code: "driver_age", message: "Le conducteur doit avoir au moins 21 ans." });
    }
    if (input.driverAge > 99) {
        issues.push({ code: "driver_age_max", message: "Âge conducteur invalide." });
    }
    if (!isValidIsoDate(input.licenseIssuedAt)) {
        issues.push({ code: "license_date", message: "Date d'obtention du permis invalide." });
    } else {
        const years = (toUtcMs(pickupDate, "00:00") - toUtcMs(input.licenseIssuedAt, "00:00")) / (365.25 * 86_400_000);
        if (years < 1) {
            issues.push({ code: "license_seniority", message: "Permis détenu depuis moins d'un an : non éligible." });
        }
    }
    if (!(input.fuelLevel in FUEL_FRACTION)) {
        issues.push({ code: "fuel_level", message: "Niveau de carburant invalide." });
    }
    if (!Number.isFinite(input.mileageKm) || input.mileageKm < 0 || input.mileageKm > 600_000) {
        issues.push({ code: "mileage", message: "Kilométrage invalide." });
    }
    if (!Number.isFinite(input.photos) || input.photos < 4) {
        issues.push({ code: "photos", message: "4 photos minimum sont requises (avant, arrière, flancs)." });
    }
    if (!input.contractSigned) {
        issues.push({ code: "contract", message: "Le contrat doit être signé par le client." });
    }
    if (!input.balanceCollected) {
        issues.push({ code: "balance", message: "Le solde doit être encaissé avant la remise des clés." });
    }

    return {
        ok: issues.length === 0,
        issues,
        depositRequiredEur: quote.depositEur,
        zeroDeposit: quote.hasZeroDeposit,
    };
}

// ---------------------------------------------------------------------------
// Check-out (restitution) et caution
// ---------------------------------------------------------------------------

export interface CheckOutInput {
    fuelOnPickup: FuelLevel;
    fuelOnReturn: FuelLevel;
    mileageOnPickup: number;
    mileageOnReturn: number;
    damageEur?: number;
    lateMinutes?: number;
    cleaningEur?: number;
    tollsEur?: number;
    finesEur?: number;
}

export interface CheckOutResult {
    days: number;
    drivenKm: number;
    fuelPenaltyEur: number;
    latePenaltyEur: number;
    damageEur: number;
    cleaningEur: number;
    otherEur: number;
    totalChargesEur: number;
    totalChargesMad: number;
    depositEur: number;
    depositRefundEur: number;
    depositRefundMad: number;
    amountDueByClientEur: number;
    amountDueByClientMad: number;
}

export function checkoutSettlement(
    input: CheckOutInput,
    quote: Quote,
    options: { dailyRateEur?: number } = {}
): CheckOutResult {
    const days = quote.days;
    // Kilométrage illimité : le relevé sert à l'état des lieux, jamais à facturer.
    const drivenKm = Math.max(0, Math.round((input.mileageOnReturn ?? 0) - (input.mileageOnPickup ?? 0)));

    const pickupFraction = FUEL_FRACTION[input.fuelOnPickup] ?? 0;
    const returnFraction = FUEL_FRACTION[input.fuelOnReturn] ?? 0;
    const missingFuel = Math.max(0, pickupFraction - returnFraction);
    const fuelPenaltyEur = roundEur(missingFuel * FUEL_REFILL_EUR);

    const lateMinutes = Math.max(0, input.lateMinutes ?? 0);
    const lateDays = lateMinutes > GRACE_MINUTES ? Math.ceil((lateMinutes - GRACE_MINUTES) / 1440) : 0;
    const dailyRateEur = options.dailyRateEur ?? quote.dailyRateEur;
    const latePenaltyEur = roundEur(lateDays * dailyRateEur);

    const damageEur = Math.max(0, roundEur(input.damageEur ?? 0));
    const cleaningEur = Math.max(0, roundEur(input.cleaningEur ?? 0));
    const otherEur = Math.max(0, roundEur((input.tollsEur ?? 0) + (input.finesEur ?? 0)));

    const totalChargesEur = roundEur(
        fuelPenaltyEur + latePenaltyEur + damageEur + cleaningEur + otherEur
    );

    const depositEur = quote.depositEur;
    const depositRefundEur = Math.max(0, depositEur - totalChargesEur);
    const amountDueByClientEur = Math.max(0, totalChargesEur - depositEur);

    return {
        days,
        drivenKm,
        fuelPenaltyEur,
        latePenaltyEur,
        damageEur,
        cleaningEur,
        otherEur,
        totalChargesEur,
        totalChargesMad: roundEur(totalChargesEur * MAD_PER_EUR),
        depositEur,
        depositRefundEur,
        depositRefundMad: roundEur(depositRefundEur * MAD_PER_EUR),
        amountDueByClientEur,
        amountDueByClientMad: roundEur(amountDueByClientEur * MAD_PER_EUR),
    };
}

// ---------------------------------------------------------------------------
// Référence de dossier (avec clé de contrôle anti-énumération)
// ---------------------------------------------------------------------------

const REF_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function bookingRefCheckDigit(digits: string): string {
    let sum = 0;
    for (let i = 0; i < digits.length; i += 1) {
        sum += Number(digits[i]) * (i + 7);
    }
    return REF_ALPHABET[sum % REF_ALPHABET.length];
}

export function generateBookingRef(random: () => number = Math.random): string {
    const n = Math.floor(random() * 90_000) + 10_000;
    const digits = String(n).padStart(5, "0");
    return `ZW-${digits}${bookingRefCheckDigit(digits)}`;
}

export function isValidBookingRef(ref: string): boolean {
    if (typeof ref !== "string") return false;
    const match = /^ZW-(\d{5})([0-9A-Z])$/.exec(ref);
    if (!match) return false;
    return bookingRefCheckDigit(match[1]) === match[2];
}

// ---------------------------------------------------------------------------
// Cycle de vie : quels emails, quand, une seule fois
// ---------------------------------------------------------------------------

export type LifecycleEmailType =
    | "h1_unpaid"
    | "j7_prepare"
    | "j3_flight"
    | "j1_pickup"
    | "j0_checkin"
    | "jr_return"
    | "j1_review"
    | "rebook_business"
    | "rebook_holiday";

const BUSINESS_HUBS = new Set(["casablanca", "rabat", "tanger"]);

/**
 * Déplacement professionnel probable : location courte (≤ 4 jours), prise en charge du lundi au jeudi,
 * dans une ville d'affaires. Ces clients reviennent dans le mois ; les vacanciers et la diaspora
 * reviennent l'année suivante, aux mêmes dates.
 */
export function isLikelyBusinessTrip(booking: { pickupDate: string; days: number; pickupHub: string }): boolean {
    const weekday = new Date(`${booking.pickupDate}T12:00:00Z`).getUTCDay(); // 0 = dimanche
    return booking.days <= 4 && weekday >= 1 && weekday <= 4 && BUSINESS_HUBS.has(booking.pickupHub);
}

export interface LifecycleEmail {
    type: LifecycleEmailType;
    sendAt: string;
    key: string;
}

const DAY = 86_400_000;

export function planLifecycleEmails(booking: {
    ref: string;
    pickupDate: string;
    pickupTime: string;
    returnDate: string;
    returnTime: string;
    days?: number;
    pickupHub?: string;
    hasFlightNumber?: boolean;
}): LifecycleEmail[] {
    const pickup = toUtcMs(booking.pickupDate, booking.pickupTime);
    // Les rappels partent à 9h00 heure locale du jour concerné, pas 7×24h avant
    // l'heure exacte de prise en charge (sinon un vol à 22h envoie le J-7 à 15h).
    const pickupDay = toUtcMs(booking.pickupDate, "00:00");
    const dropoffDay = toUtcMs(booking.returnDate, "00:00");

    const business = isLikelyBusinessTrip({
        pickupDate: booking.pickupDate,
        days: booking.days ?? 99,
        pickupHub: booking.pickupHub ?? "",
    });

    const schedule: Array<{ type: LifecycleEmailType; at: number }> = [
        ...(booking.hasFlightNumber ? [] : [{ type: "j3_flight" as const, at: pickupDay - 3 * DAY + 9 * 3_600_000 }]),
        { type: "j1_pickup", at: pickupDay - DAY + 9 * 3_600_000 },
        { type: "jr_return", at: dropoffDay + 8 * 3_600_000 },
        { type: "j1_review", at: dropoffDay + DAY + 11 * 3_600_000 },
        business
            ? { type: "rebook_business", at: dropoffDay + 21 * DAY + 10 * 3_600_000 }
            : // Vacanciers et diaspora : 60 jours avant les mêmes dates l'année suivante.
              { type: "rebook_holiday", at: pickupDay + 365 * DAY - 60 * DAY + 10 * 3_600_000 },
    ];

    return schedule.map((item) => ({
        type: item.type,
        sendAt: new Date(item.at).toISOString(),
        key: `${booking.ref}:${item.type}`,
    }));
}

const LIFECYCLE_STATUSES: Record<LifecycleEmailType, BookingStatus[]> = {
    h1_unpaid: ["awaiting_payment"],
    j7_prepare: ["confirmed"],
    j3_flight: ["confirmed"],
    j1_pickup: ["confirmed"],
    j0_checkin: ["confirmed"],
    jr_return: ["checked_in", "confirmed"],
    j1_review: ["completed", "checked_out", "confirmed"],
    rebook_business: ["completed", "checked_out"],
    rebook_holiday: ["completed", "checked_out"],
};

export function dueLifecycleEmails(
    booking: BookingRecord,
    now: Date = new Date(),
    alreadySent: string[] = []
): LifecycleEmail[] {
    const sent = new Set(alreadySent);
    const created = Date.parse(booking.createdAt);
    const plan = planLifecycleEmails({ ...booking.rental, ref: booking.ref, hasFlightNumber: Boolean(booking.client.flightNumber) });
    // Relance d'un dossier non payé 1h après création, seulement s'il est récent (pas de rattrapage massif au déploiement).
    if (Number.isFinite(created) && now.getTime() - created < 2 * DAY) {
        plan.unshift({ type: "h1_unpaid", sendAt: new Date(created + 3_600_000).toISOString(), key: `${booking.ref}:h1_unpaid` });
    }
    return plan.filter(
        (email) =>
            !sent.has(email.key) &&
            LIFECYCLE_STATUSES[email.type].includes(booking.status) &&
            new Date(email.sendAt).getTime() <= now.getTime()
    );
}

// ---------------------------------------------------------------------------
// Dossier (shape partagée entre le store, les routes et l'UI)
// ---------------------------------------------------------------------------

export interface BookingClient {
    fullName: string;
    email: string;
    phone: string;
    flightNumber?: string;
    notes?: string;
}

export interface BookingRental {
    vehicleId: string;
    vehicleName: string;
    vehicleCategory?: string;
    vehicleImage?: string;
    transmission: Transmission;
    pickupHub: string;
    hubName: string;
    returnHub: string;
    airportCode?: string;
    meetingPointDetail?: string;
    pickupDate: string;
    pickupTime: string;
    returnDate: string;
    returnTime: string;
    days: number;
}

export interface BookingEvent {
    at: string;
    type: string;
    actor: "client" | "vendor" | "system" | "admin";
    note?: string;
}

export interface BookingAttachment {
    id: string;
    name: string;
    category: "license" | "passport" | "flight" | "voucher" | "contract" | "inspection" | "other";
    url: string;
    storagePath?: string;
    mimeType?: string;
    sizeBytes?: number;
    visibleToVendor: boolean;
    uploadedAt: string;
    uploadedBy: string;
}

export interface BookingPartnerQuote {
    id: string;
    agencyId?: string;
    agencyName: string;
    totalNetMad: number;
    dailyNetMad?: number;
    deliveryMad?: number;
    returnMad?: number;
    depositMad?: number;
    pisteAllowed?: boolean;
    notes?: string;
    quotedAt: string;
}

export interface BookingOpsChecklist {
    stripePaid?: boolean;
    licenseReceived?: boolean;
    flightConfirmed?: boolean;
    vendorConfirmed?: boolean;
    depositTermsValidated?: boolean;
}

export interface BookingRecord {
    ref: string;
    version: number;
    status: BookingStatus;
    locale: Locale;
    createdAt: string;
    updatedAt: string;
    accessToken: string;
    client: BookingClient;
    rental: BookingRental;
    quote: Quote;
    paidEur: number;
    /** Part encaissée en ligne mais due au partenaire (ex: loyer 100 % Stripe). Déduite des acomptes/marge dans /admin. */
    partnerOwedEur?: number;
    events: BookingEvent[];
    lifecycleSent: string[];
    checkin?: {
        at: string;
        fuelLevel: FuelLevel;
        mileageKm: number;
        photos: number;
        driverAge: number;
        licenseIssuedAt: string;
    };
    checkout?: {
        at: string;
        result: CheckOutResult;
        photos: number;
        notes?: string;
    };
    kyc?: {
        uploadedAt: string;
        verified: boolean;
        driverAge: number;
        licenseNumber: string;
        licenseFile?: string;
        passportFile?: string;
    };
    stripeSessionId?: string;
    assignedVendor?: {
        id: string;
        name: string;
        phone: string;
        email?: string;
        lang: "fr" | "ar";
        balanceMad?: number;
        netCostMad?: number;
        pisteAllowed?: boolean;
        assignedAt: string;
    };
    attachments?: BookingAttachment[];
    partnerQuotes?: BookingPartnerQuote[];
    opsChecklist?: BookingOpsChecklist;
    internalNotes?: string;
    attribution?: {
        source: string;
        referrer?: string;
        utmSource?: string;
        utmMedium?: string;
        utmCampaign?: string;
        landingPage?: string;
    };
    /** Complément à encaisser après une modification de dates (calculé serveur). */
    pendingPayment?: { kind: "acompte" | "change"; amountEur: number; createdAt: string };
    /** Avis laissé par le client via le lien du voucher : vérifié par construction (dossier réel terminé). */
    review?: { at: string; rating: number; comment: string };
}

/** Projection envoyée au navigateur : jamais de token ni d'événements internes. */
export interface PublicBooking {
    ref: string;
    status: BookingStatus;
    locale: Locale;
    createdAt: string;
    updatedAt: string;
    client: { fullName: string; email: string; phone: string; flightNumber?: string; notes?: string };
    rental: BookingRental;
    quote: Quote;
    paidEur: number;
    /** Part encaissée en ligne mais due au partenaire (ex: loyer 100 % Stripe). Déduite des acomptes/marge dans /admin. */
    partnerOwedEur?: number;
    lifecycle: LifecycleEmail[];
}

export function maskPiiName(name: string): string {
    const parts = name.trim().split(/\s+/);
    return parts.map((p) => (p.length <= 2 ? `${p[0]}*` : `${p[0]}***${p[p.length - 1]}`)).join(" ");
}

export function maskPiiPhone(phone: string): string {
    const digits = phone.replace(/\s+/g, "");
    if (digits.length <= 4) return "****";
    return `${digits.slice(0, 4)} ** ** ${digits.slice(-2)}`;
}

export function maskPiiEmail(email: string): string {
    const parts = email.split("@");
    if (parts.length !== 2) return "***@***.***";
    const [user, domain] = parts;
    const maskedUser = user.length <= 2 ? `${user[0]}*` : `${user[0]}***${user[user.length - 1]}`;
    return `${maskedUser}@${domain}`;
}

export function toPublicBooking(record: BookingRecord, options?: { maskPii?: boolean }): PublicBooking {
    const client = options?.maskPii
        ? {
            fullName: maskPiiName(record.client.fullName),
            phone: maskPiiPhone(record.client.phone),
            email: maskPiiEmail(record.client.email),
            flightNumber: record.client.flightNumber,
            notes: "",
        }
        : record.client;

    return {
        ref: record.ref,
        status: record.status,
        locale: record.locale,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        client,
        rental: record.rental,
        quote: record.quote,
        paidEur: record.paidEur,
        lifecycle: planLifecycleEmails({ ...record.rental, ref: record.ref }),
    };
}

export function localizeVehicleName(name: string, locale: Locale): string {
    if (!name || locale === "fr") return name;
    if (locale === "en") {
        return name
            .replace(/\(7 Places\)/gi, "(7-Seater)")
            .replace(/\(9 Places\)/gi, "(9-Seater)")
            .replace(/\bAutomatique\b/gi, "Automatic")
            .replace(/\bManuelle\b/gi, "Manual");
    }
    if (locale === "es") {
        return name
            .replace(/\(7 Places\)/gi, "(7 Plazas)")
            .replace(/\(9 Places\)/gi, "(9 Plazas)")
            .replace(/\bAutomatique\b/gi, "Automático")
            .replace(/\bManuelle\b/gi, "Manual");
    }
    if (locale === "nl") {
        return name
            .replace(/\(7 Places\)/gi, "(7 Zitplaatsen)")
            .replace(/\(9 Places\)/gi, "(9 Zitplaatsen)")
            .replace(/\bAutomatique\b/gi, "Automaat")
            .replace(/\bManuelle\b/gi, "Handgeschakeld");
    }
    return name;
}

export function localizeMeetingPointText(meeting: string, hubSlug: string, locale: Locale): string {
    if (!meeting || locale === "fr") return meeting;
    const meetingMap: Record<string, Record<"en" | "es" | "nl", string>> = {
        marrakech: {
            en: "Terminal 1 Arrivals, main exit, Parking P2 (representative waiting with name sign)",
            es: "Terminal 1 Llegadas, salida principal, Parking P2 (agente con cartel nominativo)",
            nl: "Terminal 1 Aankomst, hoofduitgang, Parking P2 (agent wacht met naambordje)",
        },
        agadir: {
            en: "Al Massira Arrivals Hall, facing drop-off area (key handover in 3 min)",
            es: "Hall de Llegadas Al Massira, frente a la zona de parada rápida (llaves en 3 min)",
            nl: "Aankomsthal Al Massira, tegenover de kiss & ride (sleuteloverdracht in 3 min)",
        },
        casablanca: {
            en: "Terminal 1 & 2 Arrivals area, meeting point facing ONCF / Official Taxis counter",
            es: "Terminal 1 y 2 zona llegadas, punto de encuentro frente al mostrador ONCF / Taxis",
            nl: "Terminal 1 & 2 Aankomstzone, ontmoetingspunt tegenover ONCF / Officiële taxi balie",
        },
        tanger: {
            en: "Ibn Battouta Departures/Arrivals parking or Tanger-Ville Port ferry pier",
            es: "Parking Salidas/Llegadas Ibn Battouta o muelle del Puerto Tanger-Ville",
            nl: "Parkeerplaats Vertrek/Aankomst Ibn Battouta of havenkade Tanger-Ville",
        },
        fes: {
            en: "Saïss Terminal Exit, designated parking for verified partner agencies",
            es: "Salida Terminal Saïss, parking reservado para agencias verificadas",
            nl: "Uitgang Saïss Terminal, gereserveerde parkeerplaats geverifieerde partners",
        },
        rabat: {
            en: "Rabat-Salé Terminal, express drop-off area",
            es: "Terminal Rabat-Salé, zona de parada exprés",
            nl: "Terminal Rabat-Salé, express drop-off zone",
        },
        ouarzazate: {
            en: "Ouarzazate OZZ main single arrivals hall",
            es: "Hall único de Llegadas Ouarzazate OZZ",
            nl: "Centrale Aankomsthal Ouarzazate OZZ",
        },
        nador: {
            en: "Al Aroui parking facing arrivals or Beni Ensar ferry pier",
            es: "Parking Al Aroui frente a llegadas o muelle ferry Beni Ensar",
            nl: "Parkeerplaats Al Aroui tegenover aankomst of ferrykade Beni Ensar",
        },
    };

    const slug = hubSlug?.toLowerCase();
    if (slug && meetingMap[slug]?.[locale as "en" | "es" | "nl"]) {
        return meetingMap[slug][locale as "en" | "es" | "nl"];
    }

    if (meeting.includes("pancarte nominative") || meeting.includes("l'agent vous attend") || meeting.includes("Arrivées")) {
        if (locale === "en") return "Terminal Arrivals (representative waiting with name sign)";
        if (locale === "es") return "Terminal Llegadas (agente con cartel nominativo)";
        if (locale === "nl") return "Terminal Aankomst (agent wacht met naambordje)";
    }
    return meeting;
}

/** Adaptateur vers le format "voucher" consommé par /booking/[ref]. */
export function buildVoucher(record: BookingRecord, options?: { maskPii?: boolean }) {
    const { rental, quote } = record;
    const locale = (record.locale as Locale) || "fr";

    const client = options?.maskPii
        ? {
            fullName: maskPiiName(record.client.fullName),
            phone: maskPiiPhone(record.client.phone),
            email: maskPiiEmail(record.client.email),
            flightNumber: record.client.flightNumber,
            notes: "",
        }
        : {
            fullName: record.client.fullName,
            phone: record.client.phone,
            email: record.client.email,
            flightNumber:
                record.client.flightNumber ??
                (locale === "en" ? "To be specified" : locale === "es" ? "Por especificar" : locale === "nl" ? "Nog op te geven" : "À préciser"),
            notes: record.client.notes ?? "",
        };

    const fuelPolicy =
        locale === "en"
            ? "Same-to-Same fuel level"
            : locale === "es"
            ? "Mismo nivel de combustible (Same-to-same)"
            : locale === "nl"
            ? "Gelijk brandstofniveau (Same-to-same)"
            : "Niveau identique (Same-to-Same)";

    const depositPolicy = quote.hasZeroDeposit
        ? (locale === "en" ? "€0 security deposit" : locale === "es" ? "0 € de fianza" : locale === "nl" ? "€0 borgsom" : "0 € de caution")
        : (locale === "en" ? `€${quote.depositEur} security deposit` : locale === "es" ? `${quote.depositEur} € de fianza` : locale === "nl" ? `€${quote.depositEur} borgsom` : `${quote.depositEur} € de caution`);

    return {
        ref: record.ref,
        locale: record.locale,
        createdAt: record.createdAt,
        status: record.status,
        client,
        rental: {
            vehicleId: rental.vehicleId,
            vehicleName: localizeVehicleName(rental.vehicleName, locale),
            vehicleCategory: rental.vehicleCategory ?? "",
            vehicleImage: rental.vehicleImage ?? "",
            pickupHub: rental.pickupHub,
            hubName: rental.hubName,
            airportName: rental.hubName,
            airportCode: rental.airportCode ?? "",
            meetingPointDetail: localizeMeetingPointText(rental.meetingPointDetail ?? "", rental.pickupHub ?? "", locale),
            pickupDate: rental.pickupDate,
            returnDate: rental.returnDate,
            days: rental.days,
            fuelPolicy,
            depositPolicy,
        },
        financials: {
            currency: quote.currency,
            dailyPriceEur: quote.dailyRateEur,
            dailyPriceMad: quote.dailyRateMad,
            vendorUpsellsEur: 0,
            vendorUpsellsMad: 0,
            platformUpsellsEur: quote.extrasEur,
            platformUpsellsMad: quote.extrasMad,
            depositAcompteEur: quote.acompteEur,
            depositAcompteMad: quote.acompteMad,
            balanceOnSiteEur: quote.balanceEur,
            balanceOnSiteMad: quote.balanceMad,
            selectedUpsells: quote.upsells,
            totalEur: quote.totalEur,
            totalMad: quote.totalMad,
            cautionEur: quote.depositEur,
            cautionMad: quote.depositMad,
        },
    };
}

// ---------------------------------------------------------------------------
// Validation des entrées API (aucune confiance dans le client)
// ---------------------------------------------------------------------------

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

export interface CreateBookingInput {
    vehicleId: string;
    pickupHub: string;
    returnHub?: string;
    pickupDate: string;
    pickupTime: string;
    returnDate: string;
    returnTime: string;
    upsells: string[];
    driverAge?: number;
    currency: Currency;
    locale: Locale;
    client: { fullName: string; email: string; phone: string; flightNumber?: string; notes?: string };
    attribution?: {
        source: string;
        referrer?: string;
        utmSource?: string;
        utmMedium?: string;
        utmCampaign?: string;
        landingPage?: string;
    };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const PHONE = /^\+?[0-9][0-9\s().-]{6,19}$/;
const LOCALES: Locale[] = ["fr", "en", "es", "nl"];

export function validateCreateBooking(input: unknown): ValidationResult<CreateBookingInput> {
    const errors: string[] = [];
    if (!input || typeof input !== "object") {
        return { ok: false, errors: ["Corps de requête invalide"] };
    }
    const body = input as Record<string, unknown>;

    const vehicleId = typeof body.vehicleId === "string" ? body.vehicleId.trim() : "";
    if (!vehicleId) errors.push("vehicleId requis");

    const pickupHub = typeof body.pickupHub === "string" ? body.pickupHub.trim() : "";
    if (!pickupHub) errors.push("pickupHub requis");

    const pickupDate = body.pickupDate;
    const returnDate = body.returnDate;
    const pickupTime = body.pickupTime;
    const returnTime = body.returnTime;

    if (!isValidIsoDate(pickupDate)) errors.push("pickupDate invalide (YYYY-MM-DD)");
    if (!isValidIsoDate(returnDate)) errors.push("returnDate invalide (YYYY-MM-DD)");
    if (!isValidTime(pickupTime)) errors.push("pickupTime invalide (HH:MM)");
    if (!isValidTime(returnTime)) errors.push("returnTime invalide (HH:MM)");

    if (typeof pickupDate === "string" && typeof returnDate === "string" && isValidIsoDate(pickupDate) && isValidIsoDate(returnDate)) {
        if (toUtcMs(returnDate, typeof returnTime === "string" && isValidTime(returnTime) ? returnTime : "00:00") <=
            toUtcMs(pickupDate, typeof pickupTime === "string" && isValidTime(pickupTime) ? pickupTime : "00:00")) {
            errors.push("La restitution doit être postérieure à la prise en charge");
        }
    }

    const upsellsRaw = Array.isArray(body.upsells) ? body.upsells : [];
    const upsells = upsellsRaw.filter((id): id is string => typeof id === "string" && UPSELL_IDS.includes(id));
    if (upsellsRaw.length !== upsells.length) {
        errors.push("Option inconnue dans le panier");
    }

    const currency: Currency = body.currency === "MAD" ? "MAD" : "EUR";
    const locale: Locale = LOCALES.includes(body.locale as Locale) ? (body.locale as Locale) : "fr";

    const rawClient = (body.client ?? {}) as Record<string, unknown>;
    const fullName = typeof rawClient.fullName === "string" ? rawClient.fullName.trim() : "";
    const email = typeof rawClient.email === "string" ? rawClient.email.trim().toLowerCase() : "";
    const phone = typeof rawClient.phone === "string" ? rawClient.phone.trim() : "";

    if (fullName.length < 2 || fullName.length > 120) errors.push("Nom du client invalide");
    if (!EMAIL.test(email)) errors.push("Email invalide");
    if (!PHONE.test(phone)) errors.push("Téléphone invalide");

    const driverAge = typeof body.driverAge === "number" ? body.driverAge : Number(body.driverAge);
    if (body.driverAge !== undefined && (!Number.isFinite(driverAge) || driverAge < 18 || driverAge > 99)) {
        errors.push("Âge conducteur invalide");
    }

    if (errors.length > 0) return { ok: false, errors };

    let attribution: CreateBookingInput["attribution"];
    if (body.attribution && typeof body.attribution === "object") {
        const a = body.attribution as Record<string, unknown>;
        const clean = (v: unknown, max: number) =>
            typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;
        const source = clean(a.source, 80);
        if (source) {
            attribution = {
                source,
                referrer: clean(a.referrer, 300),
                utmSource: clean(a.utmSource, 80),
                utmMedium: clean(a.utmMedium, 80),
                utmCampaign: clean(a.utmCampaign, 120),
                landingPage: clean(a.landingPage, 200),
            };
        }
    }

    return {
        ok: true,
        value: {
            vehicleId,
            pickupHub,
            returnHub: typeof body.returnHub === "string" && body.returnHub.trim() ? body.returnHub.trim() : undefined,
            pickupDate: pickupDate as string,
            pickupTime: pickupTime as string,
            returnDate: returnDate as string,
            returnTime: returnTime as string,
            upsells,
            driverAge: body.driverAge === undefined ? undefined : driverAge,
            currency,
            locale,
            attribution,
            client: {
                fullName,
                email,
                phone,
                flightNumber:
                    typeof rawClient.flightNumber === "string" ? rawClient.flightNumber.trim().slice(0, 20) : undefined,
                notes: typeof rawClient.notes === "string" ? rawClient.notes.trim().slice(0, 500) : undefined,
            },
        },
    };
}

/** Un conducteur peut-il louer ce véhicule (permis, âge) ? */
export function isVehicleEligible(vehicle: VehicleRate, driverAge?: number): boolean {
    if (!driverAge) return true;
    if (driverAge < 21) return false;
    if (vehicle.seats >= 7 && driverAge < 25) return true;
    return true;
}

// ---------------------------------------------------------------------------
// Avis vérifiés (uniquement issus de dossiers réels terminés)
// ---------------------------------------------------------------------------

export const REVIEWABLE_STATUSES: BookingStatus[] = ["checked_out", "completed"];

/** Valide la saisie client. Renvoie un message d'erreur ou l'avis normalisé. */
export function parseReview(input: { rating?: unknown; comment?: unknown }): { rating: number; comment: string } | string {
    const rating = Number(input.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return "Note invalide (1 à 5).";
    const comment = typeof input.comment === "string" ? input.comment.trim().replace(/\s+/g, " ") : "";
    if (comment.length > 1000) return "Commentaire trop long (1000 caractères max).";
    return { rating, comment };
}

export interface ReviewSummary {
    count: number;
    average: number;
    latest: Array<{ firstName: string; hubName: string; vehicleName: string; rating: number; comment: string; at: string }>;
}

export function summarizeReviews(records: BookingRecord[], latestCount = 3): ReviewSummary {
    const reviewed = records
        .filter((r) => r.review && REVIEWABLE_STATUSES.includes(r.status))
        .sort((a, b) => b.review!.at.localeCompare(a.review!.at));
    const count = reviewed.length;
    const average = count ? Math.round((reviewed.reduce((sum, r) => sum + r.review!.rating, 0) / count) * 10) / 10 : 0;
    return {
        count,
        average,
        // On affiche les derniers avis avec texte, sans filtrer sur la note : pas de cherry-picking.
        latest: reviewed
            .filter((r) => r.review!.comment)
            .slice(0, latestCount)
            .map((r) => ({
                firstName: r.client.fullName.split(" ")[0] || "Client",
                hubName: r.rental.hubName,
                vehicleName: r.rental.vehicleName,
                rating: r.review!.rating,
                comment: r.review!.comment,
                at: r.review!.at,
            })),
    };
}

/** Numéro de vol IATA : 2-3 caractères de compagnie (au moins une lettre) puis 1 à 4 chiffres, lettre optionnelle (AF1234, TO4560, 3O123). */
export function normalizeFlightNumber(raw: string): string | null {
    const clean = raw.toUpperCase().replace(/[\s-]/g, "");
    const m = clean.match(/^([A-Z0-9]{2,3}?)(\d{1,4})([A-Z]?)$/);
    if (!m || !/[A-Z]/.test(m[1])) return null;
    return clean;
}
