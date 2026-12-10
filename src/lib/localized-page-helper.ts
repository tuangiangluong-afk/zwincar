import { isCityVehicleIndexable } from "./city-vehicle-fit.ts";
import { isHubInAffiliateFallback } from "./affiliate.ts";
import type { Metadata } from "next";
import { MOROCCAN_HUBS, VEHICLE_FLEET } from "./morocco-data.ts";
import type { CityHub, VehicleModel } from "./morocco-data.ts";
import { PURCHASE_INTENTS, getPurchaseIntent, fillIntentText, intentCopyForHub } from "./intent-data.ts";
import type { PurchaseIntent } from "./intent-data.ts";
import { getTranslation, getHreflangAlternates } from "./i18n.ts";
import type { Locale } from "./i18n.ts";
import { clampTitle, clampDescription } from "./seo-meta.ts";

export function getLocalizedStaticParams(locale: Locale) {
    const paramsList: { hub: string; subslug: string }[] = [];

    MOROCCAN_HUBS.forEach((hub) => {
        // 1. Vehicle Pages
        VEHICLE_FLEET.forEach((vehicle) => {
            paramsList.push({
                hub: hub.slug,
                subslug: vehicle.id,
            });
        });

        // 2. Intent Pages for this locale
        PURCHASE_INTENTS.forEach((intent) => {
            paramsList.push({
                hub: hub.slug,
                subslug: intent.slugs[locale],
            });
        });
    });

    return paramsList;
}

export function getLocalizedMetadata(
    locale: Locale,
    hubSlug: string,
    subslug: string
): Metadata {
    const hub = MOROCCAN_HUBS.find((h) => h.slug === hubSlug);
    if (!hub) return { title: "Page Not Found" };

    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://zwincar.com";

    // 1. Intent check
    const intent = PURCHASE_INTENTS.find(
        (i) => i.id === subslug || i.slugs[locale] === subslug || i.slugs.fr === subslug
    );

    if (intent) {
        const copy = intentCopyForHub(intent, hub.slug);
        const title = clampTitle(fillIntentText(copy.titles[locale], hub.name, locale));
        const description = clampDescription(fillIntentText(copy.metaDescriptions[locale], hub.name, locale));

        return {
            title,
            description,
            alternates: {
                canonical: `${baseUrl}/${locale}/${hub.slug}/${intent.slugs[locale]}`,
                languages: {
                    fr: `${baseUrl}/maroc/${hub.slug}/${intent.slugs.fr}`,
                    "fr-FR": `${baseUrl}/maroc/${hub.slug}/${intent.slugs.fr}`,
                    en: `${baseUrl}/en/${hub.slug}/${intent.slugs.en}`,
                    "en-US": `${baseUrl}/en/${hub.slug}/${intent.slugs.en}`,
                    "en-GB": `${baseUrl}/en/${hub.slug}/${intent.slugs.en}`,
                    es: `${baseUrl}/es/${hub.slug}/${intent.slugs.es}`,
                    "es-ES": `${baseUrl}/es/${hub.slug}/${intent.slugs.es}`,
                    nl: `${baseUrl}/nl/${hub.slug}/${intent.slugs.nl}`,
                    "nl-NL": `${baseUrl}/nl/${hub.slug}/${intent.slugs.nl}`,
                    "x-default": `${baseUrl}/en/${hub.slug}/${intent.slugs.en}`,
                },
            },
            openGraph: {
                title,
                description,
                url: `${baseUrl}/${locale}/${hub.slug}/${intent.slugs[locale]}`,
                images: [{ url: hub.heroImage, width: 1200, height: 630 }],
            },
        };
    }

    // 2. Vehicle check
    const vehicle = VEHICLE_FLEET.find((v) => v.id === subslug);
    if (vehicle) {
        const t = getTranslation(locale);
        const vTitle = vehicle.id === "toyota-prado-tx-7places"
            ? (locale === "en" ? "Toyota Prado 7-Seater" : locale === "es" ? "Toyota Prado 7 Plazas" : "Toyota Prado 7-Persoons")
            : vehicle.name;
        const title = clampTitle(
            locale === "en"
                ? `${vTitle} Rental ${hub.name} (${hub.airportCode}) | ZwinCar`
                : locale === "es"
                ? `Alquiler ${vTitle} ${hub.name} (${hub.airportCode}) | ZwinCar`
                : `Huur ${vTitle} in ${hub.name} (${hub.airportCode}) | ZwinCar`,
            58
        );

        const isAffiliate = isHubInAffiliateFallback(hub.slug);
        const description = clampDescription(
            isAffiliate
                ? (locale === "en"
                    ? `Compare ${vehicle.name} rental rates at ${hub.name} (${hub.airportName}). Verified local partner fleet, transparent terms. From ${vehicle.dailyPriceEur} €/day.`
                    : locale === "es"
                    ? `Compare tarifas de alquiler para ${vehicle.name} en ${hub.name} (${hub.airportName}). Flota de socios verificados, precios transparentes. Desde ${vehicle.dailyPriceEur} €/día.`
                    : `Vergelijk huurprijzen voor ${vehicle.name} in ${hub.name} (${hub.airportName}). Geverifieerde partnerbedrijven, transparante voorwaarden. Vanaf ${vehicle.dailyPriceEur} €/dag.`)
                : (locale === "en"
                    ? `Rent a ${vehicle.name} in ${hub.name} (${hub.airportName}). Low deposit with Zero Excess, model or equivalent guaranteed, airport pickup included. From ${vehicle.dailyPriceEur} €/day.`
                    : locale === "es"
                    ? `Alquile un ${vehicle.name} en ${hub.name} (${hub.airportName}). Fianza reducida con Franquicia Cero, modelo o equivalente garantizado. Desde ${vehicle.dailyPriceEur} €/día.`
                    : `Huur een ${vehicle.name} in ${hub.name} (${hub.airportName}). Lage borg met Nul Eigen Risico, model of gelijkwaardig gegarandeerd. Vanaf ${vehicle.dailyPriceEur} €/dag.`)
        );

        return {
            title,
            description,
            robots: { index: isCityVehicleIndexable(hub.slug), follow: true },
            alternates: {
                canonical: `${baseUrl}/${locale}/${hub.slug}/${vehicle.id}`,
                languages: {
                    fr: `${baseUrl}/maroc/${hub.slug}/${vehicle.id}`,
                    "fr-FR": `${baseUrl}/maroc/${hub.slug}/${vehicle.id}`,
                    en: `${baseUrl}/en/${hub.slug}/${vehicle.id}`,
                    "en-US": `${baseUrl}/en/${hub.slug}/${vehicle.id}`,
                    "en-GB": `${baseUrl}/en/${hub.slug}/${vehicle.id}`,
                    es: `${baseUrl}/es/${hub.slug}/${vehicle.id}`,
                    "es-ES": `${baseUrl}/es/${hub.slug}/${vehicle.id}`,
                    nl: `${baseUrl}/nl/${hub.slug}/${vehicle.id}`,
                    "nl-NL": `${baseUrl}/nl/${hub.slug}/${vehicle.id}`,
                    "x-default": `${baseUrl}/en/${hub.slug}/${vehicle.id}`,
                },
            },
            openGraph: {
                title,
                description,
                url: `${baseUrl}/${locale}/${hub.slug}/${vehicle.id}`,
                images: [{ url: vehicle.image, width: 1200, height: 630 }],
            },
        };
    }

    return { title: "Page Not Found" };
}
