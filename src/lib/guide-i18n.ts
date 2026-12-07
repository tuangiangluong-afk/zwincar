import { MOROCCO_GUIDES, type MoroccoGuide } from "@/data/morocco-guides";
import { MOROCCO_GUIDES_EN } from "@/data/morocco-guides-en";
import { MOROCCO_GUIDES_ES } from "@/data/morocco-guides-es";
import { MOROCCO_GUIDES_NL } from "@/data/morocco-guides-nl";
import type { Locale } from "@/lib/i18n";

/**
 * Lien entre les 4 versions d'un même guide.
 * Le slug FR sert de pivot : FR.alternateSlug = slug EN, ES/NL.alternateSlug = slug FR.
 */

export const SITE_URL = "https://zwincar.com";

export const GUIDES_BY_LOCALE: Record<Locale, MoroccoGuide[]> = {
    fr: MOROCCO_GUIDES,
    en: MOROCCO_GUIDES_EN as MoroccoGuide[],
    es: MOROCCO_GUIDES_ES,
    nl: MOROCCO_GUIDES_NL,
};

const HREFLANG: Record<Locale, string[]> = {
    fr: ["fr", "fr-FR"],
    en: ["en", "en-US"],
    es: ["es", "es-ES"],
    nl: ["nl", "nl-NL"],
};

export function guidesIndexPath(locale: Locale): string {
    return locale === "fr" ? "/guides" : `/${locale}/guides`;
}

export function guidePath(locale: Locale, slug: string): string {
    return `${guidesIndexPath(locale)}/${slug}`;
}

export function getGuide(locale: Locale, slug: string): MoroccoGuide | undefined {
    return GUIDES_BY_LOCALE[locale].find((g) => g.slug === slug);
}

function pivotSlug(locale: Locale, slug: string): string | undefined {
    if (locale === "fr") return getGuide("fr", slug)?.slug;
    if (locale === "en") return MOROCCO_GUIDES.find((g) => g.alternateSlug === slug)?.slug;
    return getGuide(locale, slug)?.alternateSlug;
}

/** Slug du même guide dans chaque langue où il existe. */
export function guideSlugsAcrossLocales(locale: Locale, slug: string): Partial<Record<Locale, string>> {
    const fr = pivotSlug(locale, slug);
    const out: Partial<Record<Locale, string>> = { [locale]: slug };
    if (!fr) return out;
    out.fr = fr;
    const en = getGuide("fr", fr)?.alternateSlug;
    if (en && getGuide("en", en)) out.en = en;
    for (const l of ["es", "nl"] as const) {
        const g = GUIDES_BY_LOCALE[l].find((x) => x.alternateSlug === fr);
        if (g) out[l] = g.slug;
    }
    return out;
}

/** Chemins (relatifs) du guide dans chaque langue : sélecteur de langue et liens "lire en …". */
export function guideLocalePaths(locale: Locale, slug: string): Partial<Record<Locale, string>> {
    const slugs = guideSlugsAcrossLocales(locale, slug);
    const out: Partial<Record<Locale, string>> = {};
    for (const [l, s] of Object.entries(slugs) as [Locale, string][]) out[l] = guidePath(l, s);
    return out;
}

/** hreflang complet (réciproque sur les 4 langues) ; x-default = EN si présent, sinon FR. */
export function guideHreflang(locale: Locale, slug: string): Record<string, string> {
    const paths = guideLocalePaths(locale, slug);
    const languages: Record<string, string> = {};
    for (const [l, p] of Object.entries(paths) as [Locale, string][]) {
        for (const code of HREFLANG[l]) languages[code] = `${SITE_URL}${p}`;
    }
    const def = paths.en ?? paths.fr ?? paths[locale];
    if (def) languages["x-default"] = `${SITE_URL}${def}`;
    return languages;
}

/** hreflang des pages index /guides. */
export function guidesIndexHreflang(): Record<string, string> {
    const languages: Record<string, string> = {};
    for (const l of ["fr", "en", "es", "nl"] as Locale[]) {
        for (const code of HREFLANG[l]) languages[code] = `${SITE_URL}${guidesIndexPath(l)}`;
    }
    languages["x-default"] = `${SITE_URL}/en/guides`;
    return languages;
}
