import frData from "./morocco-guides-fr.json";
import enData from "./morocco-guides-en.json";
import esData from "./morocco-guides-es.json";
import nlData from "./morocco-guides-nl.json";
import airportsFr from "./guides-airports-fr.json";
import airportsEn from "./guides-airports-en.json";

export interface GuideCardSummary {
    slug: string;
    title: string;
    shortTitle: string;
    category: string;
    heroImage: string;
    readTimeMinutes: number;
    metaDescription: string;
    alternateSlug: string;
    publishedAt: string;
    author: {
        name: string;
        role: string;
        avatar: string;
    };
}

const toCard = (g: any): GuideCardSummary => ({
    slug: g.slug,
    title: g.title,
    shortTitle: g.shortTitle || g.title,
    category: g.category,
    heroImage: g.heroImage,
    readTimeMinutes: g.readTimeMinutes || 5,
    metaDescription: g.metaDescription,
    alternateSlug: g.alternateSlug,
    publishedAt: g.publishedAt,
    author: { name: g.author.name, role: g.author.role, avatar: g.author.avatar },
});

export const GUIDES_SUMMARY_FR: GuideCardSummary[] = ([...frData, ...airportsFr] as any[]).map((g) => ({
    slug: g.slug,
    title: g.title,
    shortTitle: g.shortTitle || g.title,
    category: g.category,
    heroImage: g.heroImage,
    readTimeMinutes: g.readTimeMinutes || 5,
    metaDescription: g.metaDescription,
    alternateSlug: g.alternateSlug,
    publishedAt: g.publishedAt,
    author: {
        name: g.author.name,
        role: g.author.role,
        avatar: g.author.avatar,
    },
}));

export const GUIDES_SUMMARY_EN: GuideCardSummary[] = ([...enData, ...airportsEn] as any[]).map((g) => ({
    slug: g.slug,
    title: g.title,
    shortTitle: g.shortTitle || g.title,
    category: g.category,
    heroImage: g.heroImage,
    readTimeMinutes: g.readTimeMinutes || 5,
    metaDescription: g.metaDescription,
    alternateSlug: g.alternateSlug,
    publishedAt: g.publishedAt,
    author: {
        name: g.author.name,
        role: g.author.role,
        avatar: g.author.avatar,
    },
}));

export const GUIDES_SUMMARY_ES: GuideCardSummary[] = (esData as any[]).map(toCard);
export const GUIDES_SUMMARY_NL: GuideCardSummary[] = (nlData as any[]).map(toCard);

type GuideLocale = "fr" | "en" | "es" | "nl";

const POOLS: Record<GuideLocale, GuideCardSummary[]> = {
    fr: GUIDES_SUMMARY_FR,
    en: GUIDES_SUMMARY_EN,
    es: GUIDES_SUMMARY_ES,
    nl: GUIDES_SUMMARY_NL,
};

// Sujets prioritaires par ville, exprimés en slug EN (pivot traduit ensuite dans chaque langue).
const HUB_TOPICS: Record<string, string[]> = {
    marrakech: ["marrakech-menara-airport-rak-car-rental-terminal-guide", "tizi-n-tichka-pass-driving-guide-atlas-road-conditions"],
    agadir: ["agadir-al-massira-airport-aga-car-rental-taghazout", "atlantic-coast-roadtrip-marrakech-essaouira-taghazout-agadir"],
    casablanca: ["casablanca-mohammed-v-airport-cmn-car-rental-guide", "morocco-toll-highways-adm-jawaz-pass-cash"],
    tanger: ["tangier-airport-tng-port-car-rental-guide", "fes-to-chefchaouen-tangier-rif-mountains-drive"],
    fes: ["fes-saiss-airport-fez-car-rental-guide", "fes-to-chefchaouen-tangier-rif-mountains-drive"],
    rabat: ["rabat-sale-airport-rba-car-rental-guide", "morocco-toll-highways-adm-jawaz-pass-cash"],
    ouarzazate: ["ouarzazate-airport-ozz-car-rental-desert-guide", "dades-todra-gorges-roadtrip-driving-tips"],
};
const DEFAULT_TOPICS = ["do-you-really-need-a-4x4-in-morocco", "morocco-toll-highways-adm-jawaz-pass-cash"];
const COMMON_TOPICS = ["morocco-car-rental-no-credit-card-debit-cards", "morocco-speed-cameras-400-mad-fine-rules"];

/** Slug EN -> carte du même guide dans la langue demandée (pivot FR). */
function localizeTopic(enSlug: string, locale: GuideLocale): GuideCardSummary | undefined {
    if (locale === "en") return GUIDES_SUMMARY_EN.find((g) => g.slug === enSlug);
    const frSlug = GUIDES_SUMMARY_FR.find((g) => g.alternateSlug === enSlug)?.slug;
    if (!frSlug) return undefined;
    if (locale === "fr") return GUIDES_SUMMARY_FR.find((g) => g.slug === frSlug);
    return POOLS[locale].find((g) => g.alternateSlug === frSlug);
}

export function getHubGuidesSummary(hubSlug: string, locale: GuideLocale | boolean = "fr"): GuideCardSummary[] {
    const loc: GuideLocale = typeof locale === "boolean" ? (locale ? "en" : "fr") : locale;
    const hub = hubSlug === "tangier" ? "tanger" : hubSlug === "fez" ? "fes" : hubSlug;
    const topics = [...(HUB_TOPICS[hub] ?? DEFAULT_TOPICS), ...COMMON_TOPICS];

    const picked: GuideCardSummary[] = [];
    for (const t of topics) {
        const card = localizeTopic(t, loc);
        if (card && !picked.some((p) => p.slug === card.slug)) picked.push(card);
    }
    // ES/NL : complète avec les autres guides disponibles dans la langue.
    for (const card of POOLS[loc]) {
        if (picked.length >= 4) break;
        if (!picked.some((p) => p.slug === card.slug)) picked.push(card);
    }
    return picked.slice(0, 4);
}

export function guidesCount(locale: GuideLocale): number {
    return POOLS[locale].length;
}
