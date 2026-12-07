import { MOROCCAN_HUBS, VEHICLE_FLEET } from "./morocco-data.ts";
import type { VehicleModel } from "./morocco-data.ts";
import { SEASONS, longStayDiscount } from "./booking-engine.ts";
import { DEFAULT_HUB_DISTRIBUTION } from "./affiliate.ts";
import type { CityHub } from "./morocco-data.ts";

/**
 * Index des tarifs ZwinCar calculé depuis les données du catalogue et le moteur de prix :
 * mêmes règles que le devis réel, donc chiffres publiables et citables tels quels.
 */

export interface CategoryPrice {
    category: VehicleModel["category"];
    categoryEn: VehicleModel["categoryEn"];
    fromEur: number;
    cheapest: string;
    models: number;
}

export function pricesByCategory(fleet: VehicleModel[] = VEHICLE_FLEET): CategoryPrice[] {
    const groups = new Map<string, VehicleModel[]>();
    for (const v of fleet) groups.set(v.category, [...(groups.get(v.category) ?? []), v]);
    return [...groups.values()]
        .map((vs) => {
            const cheapest = vs.reduce((a, b) => (b.dailyPriceEur < a.dailyPriceEur ? b : a));
            return { category: cheapest.category, categoryEn: cheapest.categoryEn, fromEur: cheapest.dailyPriceEur, cheapest: cheapest.name, models: vs.length };
        })
        .sort((a, b) => a.fromEur - b.fromEur);
}

/** Prix/jour du véhicule le moins cher selon la saison, arrondi comme le moteur. */
export function seasonalFrom(fleet: VehicleModel[] = VEHICLE_FLEET) {
    const base = Math.min(...fleet.map((v) => v.dailyPriceEur));
    return [{ months: [] as number[], multiplier: 1 }, ...SEASONS]
        .map((s) => ({ months: s.months, multiplier: s.multiplier, fromEur: Math.round(base * s.multiplier) }))
        .sort((a, b) => a.fromEur - b.fromEur);
}

/** Exemple concret : semaine (7 j) en saison standard avec la remise longue durée réelle. */
export function weekExample(fleet: VehicleModel[] = VEHICLE_FLEET) {
    const v = fleet.reduce((a, b) => (b.dailyPriceEur < a.dailyPriceEur ? b : a));
    const days = 7;
    const daily = Math.round(v.dailyPriceEur * (1 - longStayDiscount(days)));
    return { vehicle: v.name, days, dailyEur: daily, totalEur: daily * days };
}

/** Prix de départ réel : le véhicule le moins cher du catalogue en saison standard (même grille dans toutes nos villes). */
export function fleetFromEur(fleet: VehicleModel[] = VEHICLE_FLEET): number {
    return Math.min(...fleet.map((v) => v.dailyPriceEur));
}

/** Ville sans loueur signé : les prix sont ceux du partenaire d'affiliation, pas les nôtres. */
export function isPartnerPricedHub(hubSlug: string): boolean {
    return DEFAULT_HUB_DISTRIBUTION[hubSlug] === "affiliate";
}

/**
 * Prix « dès » affichable pour une ville. Nos villes appliquent la grille du moteur (pas de prix par ville) ;
 * les villes en affiliation gardent l'indication partenaire de MOROCCAN_HUBS.
 */
export function hubFromPriceEur(hub: Pick<CityHub, "slug" | "avgDailyPriceEur">): number {
    return isPartnerPricedHub(hub.slug) ? hub.avgDailyPriceEur : fleetFromEur();
}

export function hubPrices() {
    return MOROCCAN_HUBS.map((h) => ({
        slug: h.slug,
        name: h.name,
        airportCode: h.airportCode,
        fromEur: hubFromPriceEur(h),
        partner: isPartnerPricedHub(h.slug),
    })).sort((a, b) => Number(a.partner) - Number(b.partner) || a.fromEur - b.fromEur);
}
