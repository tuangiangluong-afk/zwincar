import { MetadataRoute } from "next";
import { MOROCCAN_HUBS, VEHICLE_FLEET } from "@/lib/morocco-data";
import { PURCHASE_INTENTS, NATIONAL_NO_DEPOSIT_PATHS } from "@/lib/intent-data";
import { MOROCCO_GUIDES } from "@/data/morocco-guides";
import { MOROCCO_GUIDES_EN } from "@/data/morocco-guides-en";
import { SUPPORTED_LOCALES } from "@/lib/i18n";
import { isCityVehicleIndexable } from "@/lib/city-vehicle-fit";

export default function sitemap(): MetadataRoute.Sitemap {
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://zwincar.com";
    const now = new Date();

    const staticRoutes: MetadataRoute.Sitemap = [
        {
            url: baseUrl,
            lastModified: now,
            changeFrequency: "daily",
            priority: 1.0,
        },
        {
            url: `${baseUrl}/en`,
            lastModified: now,
            changeFrequency: "daily",
            priority: 1.0,
        },
        {
            url: `${baseUrl}/es`,
            lastModified: now,
            changeFrequency: "daily",
            priority: 0.95,
        },
        {
            url: `${baseUrl}/nl`,
            lastModified: now,
            changeFrequency: "daily",
            priority: 0.95,
        },
        {
            url: `${baseUrl}/guides`,
            lastModified: now,
            changeFrequency: "weekly",
            priority: 0.8,
        },
        {
            url: `${baseUrl}/en/guides`,
            lastModified: now,
            changeFrequency: "weekly",
            priority: 0.8,
        },
        {
            url: `${baseUrl}/contact`,
            lastModified: now,
            changeFrequency: "monthly",
            priority: 0.7,
        },
        {
            url: `${baseUrl}/en/contact`,
            lastModified: now,
            changeFrequency: "monthly",
            priority: 0.7,
        },
        {
            url: `${baseUrl}/es/contact`,
            lastModified: now,
            changeFrequency: "monthly",
            priority: 0.7,
        },
        {
            url: `${baseUrl}/nl/contact`,
            lastModified: now,
            changeFrequency: "monthly",
            priority: 0.7,
        },
        // Pages nationales « location voiture Maroc sans caution » (requêtes qui ramènent le plus de clics).
        ...Object.values(NATIONAL_NO_DEPOSIT_PATHS).map((p) => ({
            url: `${baseUrl}${p}`,
            lastModified: now,
            changeFrequency: "weekly" as const,
            priority: 0.95,
        })),
        {
            url: `${baseUrl}/prix-location-voiture-maroc`,
            lastModified: now,
            changeFrequency: "weekly",
            priority: 0.9,
        },
        {
            url: `${baseUrl}/en/car-rental-prices-morocco`,
            lastModified: now,
            changeFrequency: "weekly",
            priority: 0.9,
        },
        {
            url: `${baseUrl}/cgv`,
            lastModified: now,
            changeFrequency: "monthly",
            priority: 0.4,
        },
        {
            url: `${baseUrl}/mentions-legales`,
            lastModified: now,
            changeFrequency: "monthly",
            priority: 0.4,
        },
    ];

    // 1. Hub Routes in 4 Languages (FR: /maroc/[slug], Others: /[locale]/[slug])
    const hubRoutes: MetadataRoute.Sitemap = [];
    MOROCCAN_HUBS.forEach((hub) => {
        // FR
        hubRoutes.push({
            url: `${baseUrl}/maroc/${hub.slug}`,
            lastModified: now,
            changeFrequency: "daily",
            priority: 0.95,
        });

        // EN, ES, NL
        (["en", "es", "nl"] as const).forEach((locale) => {
            hubRoutes.push({
                url: `${baseUrl}/${locale}/${hub.slug}`,
                lastModified: now,
                changeFrequency: "daily",
                priority: 0.9,
            });
        });
    });

    // 2. National Vehicle Authority Pages (/vehicules/[id])
    const vehicleRoutes: MetadataRoute.Sitemap = VEHICLE_FLEET.map((vehicle) => ({
        url: `${baseUrl}/vehicules/${vehicle.id}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.85,
    }));

    // 3. City x Vehicle Landing Pages across 4 Languages (48 x 4 = 192 URLs)
    const cityVehicleRoutes: MetadataRoute.Sitemap = [];
    MOROCCAN_HUBS.filter((hub) => isCityVehicleIndexable(hub.slug)).forEach((hub) => {
        VEHICLE_FLEET.forEach((vehicle) => {
            // FR
            cityVehicleRoutes.push({
                url: `${baseUrl}/maroc/${hub.slug}/${vehicle.id}`,
                lastModified: now,
                changeFrequency: "weekly",
                priority: 0.85,
            });

            // EN, ES, NL
            (["en", "es", "nl"] as const).forEach((locale) => {
                cityVehicleRoutes.push({
                    url: `${baseUrl}/${locale}/${hub.slug}/${vehicle.id}`,
                    lastModified: now,
                    changeFrequency: "weekly",
                    priority: 0.8,
                });
            });
        });
    });

    // 4. City x Purchase Intent Landing Pages across 4 Languages (40 x 4 = 160 URLs)
    const cityIntentRoutes: MetadataRoute.Sitemap = [];
    MOROCCAN_HUBS.forEach((hub) => {
        PURCHASE_INTENTS.forEach((intent) => {
            // FR
            cityIntentRoutes.push({
                url: `${baseUrl}/maroc/${hub.slug}/${intent.slugs.fr}`,
                lastModified: now,
                changeFrequency: "daily",
                priority: 0.9,
            });

            // EN, ES, NL
            (["en", "es", "nl"] as const).forEach((locale) => {
                cityIntentRoutes.push({
                    url: `${baseUrl}/${locale}/${hub.slug}/${intent.slugs[locale]}`,
                    lastModified: now,
                    changeFrequency: "daily",
                    priority: 0.85,
                });
            });
        });
    });

    // 5. Roadtrip & Driving Guides (/guides/[slug] & /en/guides/[slug])
    const guideRoutes: MetadataRoute.Sitemap = MOROCCO_GUIDES.map((guide) => ({
        url: `${baseUrl}/guides/${guide.slug}`,
        lastModified: now,
        changeFrequency: "monthly",
        priority: 0.75,
    }));

    const guideEnRoutes: MetadataRoute.Sitemap = (MOROCCO_GUIDES_EN || []).map((guide) => ({
        url: `${baseUrl}/en/guides/${guide.slug}`,
        lastModified: now,
        changeFrequency: "monthly",
        priority: 0.75,
    }));

    // 6. Forensic Competitor Comparisons (/vs/[competitor] across 4 languages: 3 x 4 = 12 URLs)
    const vsRoutes: MetadataRoute.Sitemap = [];
    const vsCompetitors = ["discovercars", "bsp-auto", "rentalcars"];
    vsCompetitors.forEach((slug) => {
        // FR
        vsRoutes.push({
            url: `${baseUrl}/vs/${slug}`,
            lastModified: now,
            changeFrequency: "weekly",
            priority: 0.85,
        });

        // EN, ES, NL
        (["en", "es", "nl"] as const).forEach((locale) => {
            vsRoutes.push({
                url: `${baseUrl}/${locale}/vs/${slug}`,
                lastModified: now,
                changeFrequency: "weekly",
                priority: 0.85,
            });
        });
    });

    return [
        ...staticRoutes,
        ...hubRoutes,
        ...vehicleRoutes,
        ...cityVehicleRoutes,
        ...cityIntentRoutes,
        ...guideRoutes,
        ...guideEnRoutes,
        ...vsRoutes,
    ];
}
