/**
 * Activités et hébergements proposés en complément de la location (affiliation Travelpayouts).
 *
 * Règle éditoriale : on ne propose que ce qui sert quelqu'un qui a déjà une voiture
 * (activités sur place, billets, cours, guides de médina), jamais un transfert ou un bus
 * qui ferait doublon avec la location. Un seul bloc par page, sous le contenu principal,
 * marqué « lien partenaire ».
 *
 * Revenus : les liens passent par tp.media quand la campagne Travelpayouts est configurée
 * (NEXT_PUBLIC_TPX_ACTIVITIES_CAMPAIGN_ID + NEXT_PUBLIC_TPX_ACTIVITIES_P pour GetYourGuide,
 * NEXT_PUBLIC_TPX_HOTELS_CAMPAIGN_ID + NEXT_PUBLIC_TPX_HOTELS_P pour l'hébergement).
 * Sans ces variables, le lien reste un lien direct sans commission.
 */

export type ExperienceLocale = "fr" | "en" | "es" | "nl";
type L10n = Record<ExperienceLocale, string>;

export interface Experience {
    id: string;
    /** Recherche GetYourGuide (anglais, plus de résultats). */
    query: string;
    title: L10n;
    tag: L10n;
    duration: L10n;
}

const HALF_DAY: L10n = { fr: "Demi-journée", en: "Half day", es: "Medio día", nl: "Halve dag" };
const FULL_DAY: L10n = { fr: "1 journée", en: "Full day", es: "1 día", nl: "Hele dag" };
const hours = (n: number): L10n => ({ fr: `${n} h`, en: `${n} h`, es: `${n} h`, nl: `${n} u` });

const TAG = {
    desert: { fr: "Désert", en: "Desert", es: "Desierto", nl: "Woestijn" },
    culture: { fr: "Culture", en: "Culture", es: "Cultura", nl: "Cultuur" },
    nature: { fr: "Nature", en: "Nature", es: "Naturaleza", nl: "Natuur" },
    ocean: { fr: "Océan", en: "Ocean", es: "Océano", nl: "Oceaan" },
    food: { fr: "Gastronomie", en: "Food", es: "Gastronomía", nl: "Eten" },
    sky: { fr: "Vu du ciel", en: "From above", es: "Desde el cielo", nl: "Vanuit de lucht" },
    adventure: { fr: "Sensations", en: "Adventure", es: "Aventura", nl: "Avontuur" },
    history: { fr: "Histoire", en: "History", es: "Historia", nl: "Geschiedenis" },
} satisfies Record<string, L10n>;

export const HUB_EXPERIENCES: Record<string, Experience[]> = {
    marrakech: [
        {
            id: "rak-balloon",
            query: "Marrakech hot air balloon",
            title: { fr: "Montgolfière au lever du soleil au-dessus de la palmeraie", en: "Sunrise hot-air balloon over the palm grove", es: "Globo aerostático al amanecer sobre el palmeral", nl: "Ballonvaart bij zonsopgang boven de palmeraie" },
            tag: TAG.sky,
            duration: HALF_DAY,
        },
        {
            id: "rak-agafay",
            query: "Agafay desert dinner sunset",
            title: { fr: "Dîner et coucher de soleil dans le désert d'Agafay", en: "Sunset dinner in the Agafay desert", es: "Cena al atardecer en el desierto de Agafay", nl: "Diner bij zonsondergang in de Agafay-woestijn" },
            tag: TAG.desert,
            duration: hours(5),
        },
        {
            id: "rak-cooking",
            query: "Marrakech cooking class",
            title: { fr: "Cours de cuisine marocaine avec visite du souk", en: "Moroccan cooking class with souk visit", es: "Clase de cocina marroquí con visita al zoco", nl: "Marokkaanse kookles met bezoek aan de soek" },
            tag: TAG.food,
            duration: hours(4),
        },
    ],
    agadir: [
        {
            id: "aga-surf",
            query: "Taghazout surf lesson",
            title: { fr: "Cours de surf à Taghazout", en: "Surf lesson in Taghazout", es: "Clase de surf en Taghazout", nl: "Surfles in Taghazout" },
            tag: TAG.ocean,
            duration: HALF_DAY,
        },
        {
            id: "aga-quad",
            query: "Agadir quad dunes",
            title: { fr: "Quad dans les dunes autour d'Agadir", en: "Quad biking in the dunes near Agadir", es: "Quad por las dunas cerca de Agadir", nl: "Quadrijden in de duinen bij Agadir" },
            tag: TAG.adventure,
            duration: hours(2),
        },
        {
            id: "aga-hammam",
            query: "Agadir hammam",
            title: { fr: "Hammam et massage traditionnel", en: "Traditional hammam and massage", es: "Hammam y masaje tradicional", nl: "Traditionele hammam en massage" },
            tag: TAG.culture,
            duration: hours(2),
        },
    ],
    fes: [
        {
            id: "fez-medina",
            query: "Fes medina guided tour",
            title: { fr: "Visite guidée de la médina de Fès et des tanneries", en: "Guided tour of the Fez medina and tanneries", es: "Visita guiada por la medina de Fez y las curtidurías", nl: "Rondleiding door de medina van Fez en de looierijen" },
            tag: TAG.culture,
            duration: hours(4),
        },
        {
            id: "fez-cooking",
            query: "Fes cooking class",
            title: { fr: "Cours de cuisine dans un riad de Fès", en: "Cooking class in a Fez riad", es: "Clase de cocina en un riad de Fez", nl: "Kookles in een riad in Fez" },
            tag: TAG.food,
            duration: hours(4),
        },
        {
            id: "fez-volubilis",
            query: "Volubilis guided tour",
            title: { fr: "Guide sur place à Volubilis", en: "On-site guide at Volubilis", es: "Guía en Volubilis", nl: "Gids ter plaatse in Volubilis" },
            tag: TAG.history,
            duration: hours(2),
        },
    ],
    tanger: [
        {
            id: "tng-medina",
            query: "Tangier medina walking tour",
            title: { fr: "Visite à pied de la médina et de la kasbah de Tanger", en: "Walking tour of Tangier medina and kasbah", es: "Visita a pie de la medina y la kasba de Tánger", nl: "Wandeltour door de medina en kasba van Tanger" },
            tag: TAG.culture,
            duration: hours(3),
        },
        {
            id: "tng-chefchaouen",
            query: "Chefchaouen guided walking tour",
            title: { fr: "Guide local dans la médina de Chefchaouen", en: "Local guide in the Chefchaouen medina", es: "Guía local en la medina de Chefchaouen", nl: "Lokale gids in de medina van Chefchaouen" },
            tag: TAG.culture,
            duration: hours(2),
        },
    ],
    casablanca: [
        {
            id: "cmn-hassan2",
            query: "Hassan II Mosque tour",
            title: { fr: "Visite intérieure de la mosquée Hassan II", en: "Hassan II Mosque interior tour", es: "Visita al interior de la mezquita Hassan II", nl: "Bezoek aan het interieur van de Hassan II-moskee" },
            tag: TAG.culture,
            duration: hours(2),
        },
        {
            id: "cmn-food",
            query: "Casablanca food tour",
            title: { fr: "Balade gourmande dans Casablanca", en: "Casablanca food tour", es: "Ruta gastronómica por Casablanca", nl: "Culinaire tour door Casablanca" },
            tag: TAG.food,
            duration: hours(3),
        },
    ],
    rabat: [
        {
            id: "rba-tour",
            query: "Rabat guided tour",
            title: { fr: "Visite guidée de Rabat : kasbah des Oudayas et tour Hassan", en: "Rabat guided tour: Oudayas kasbah and Hassan Tower", es: "Visita guiada de Rabat: kasba de los Udayas y torre Hassan", nl: "Rondleiding Rabat: Oudaya-kasba en Hassan-toren" },
            tag: TAG.history,
            duration: hours(3),
        },
        {
            id: "rba-surf",
            query: "Rabat surf lesson",
            title: { fr: "Cours de surf à Rabat", en: "Surf lesson in Rabat", es: "Clase de surf en Rabat", nl: "Surfles in Rabat" },
            tag: TAG.ocean,
            duration: hours(2),
        },
    ],
    ouarzazate: [
        {
            id: "ozz-aitbenhaddou",
            query: "Ait Ben Haddou guided tour",
            title: { fr: "Guide local au ksar d'Aït-Ben-Haddou", en: "Local guide at the Aït Benhaddou ksar", es: "Guía local en el ksar de Aït Ben Haddou", nl: "Lokale gids in de ksar van Aït Benhaddou" },
            tag: TAG.history,
            duration: hours(2),
        },
        {
            id: "ozz-merzouga",
            query: "Merzouga camel desert camp",
            title: { fr: "Nuit en bivouac et dromadaires à Merzouga", en: "Camel ride and desert camp night in Merzouga", es: "Paseo en dromedario y noche en campamento en Merzouga", nl: "Kameeltocht en nacht in woestijnkamp in Merzouga" },
            tag: TAG.desert,
            duration: FULL_DAY,
        },
    ],
    essaouira: [
        {
            id: "esu-kitesurf",
            query: "Essaouira kitesurf lesson",
            title: { fr: "Cours de kitesurf à Essaouira", en: "Kitesurf lesson in Essaouira", es: "Clase de kitesurf en Essaouira", nl: "Kitesurfles in Essaouira" },
            tag: TAG.ocean,
            duration: hours(3),
        },
        {
            id: "esu-horse",
            query: "Essaouira horse ride beach",
            title: { fr: "Balade à cheval sur la plage d'Essaouira", en: "Horse ride on Essaouira beach", es: "Paseo a caballo por la playa de Essaouira", nl: "Paardrijden op het strand van Essaouira" },
            tag: TAG.nature,
            duration: hours(2),
        },
    ],
    tetouan: [
        {
            id: "ttu-chefchaouen",
            query: "Chefchaouen guided walking tour",
            title: { fr: "Guide local dans la médina de Chefchaouen", en: "Local guide in the Chefchaouen medina", es: "Guía local en la medina de Chefchaouen", nl: "Lokale gids in de medina van Chefchaouen" },
            tag: TAG.culture,
            duration: hours(2),
        },
    ],
    dakhla: [
        {
            id: "vil-kite",
            query: "Dakhla kitesurf lesson",
            title: { fr: "Cours de kitesurf dans la lagune de Dakhla", en: "Kitesurf lesson in the Dakhla lagoon", es: "Clase de kitesurf en la laguna de Dajla", nl: "Kitesurfles in de lagune van Dakhla" },
            tag: TAG.ocean,
            duration: hours(3),
        },
    ],
};

const HUB_ALIASES: Record<string, string> = { tangier: "tanger", fez: "fes" };

export function experiencesForHub(hubSlug: string, limit = 3): Experience[] {
    return (HUB_EXPERIENCES[HUB_ALIASES[hubSlug] ?? hubSlug] ?? []).slice(0, limit);
}

/** Les guides où un bloc d'activités est pertinent : itinéraires et aéroports, pas assurance ni réglementation. */
export function guideWantsExperiences(category: string): boolean {
    return /itin|roadtrip|ruta|route|a[eé]ro|airport|luchthaven/i.test(category);
}

function tpxMarker(): string {
    return process.env.NEXT_PUBLIC_TRAVELPAYOUTS_MARKER || "801682";
}
function tpxTrs(): string {
    return process.env.NEXT_PUBLIC_TRAVELPAYOUTS_TRS || "596733";
}

/** Enveloppe un lien dans la redirection Travelpayouts si la campagne est configurée. */
export function wrapTravelpayouts(targetUrl: string, campaignId?: string, programP?: string, subId?: string): string {
    if (!campaignId || !programP) return targetUrl;
    const sub = subId ? `&sub_id=${encodeURIComponent(subId)}` : "";
    return `https://tp.media/r?campaign_id=${campaignId}&marker=${tpxMarker()}&p=${programP}&trs=${tpxTrs()}${sub}&u=${encodeURIComponent(targetUrl)}`;
}

export function isActivitiesMonetized(): boolean {
    return Boolean(process.env.NEXT_PUBLIC_TPX_ACTIVITIES_CAMPAIGN_ID && process.env.NEXT_PUBLIC_TPX_ACTIVITIES_P);
}

export function buildActivityUrl(exp: Experience, placement: string): string {
    const target = `https://www.getyourguide.com/s/?q=${encodeURIComponent(exp.query)}`;
    return wrapTravelpayouts(
        target,
        process.env.NEXT_PUBLIC_TPX_ACTIVITIES_CAMPAIGN_ID,
        process.env.NEXT_PUBLIC_TPX_ACTIVITIES_P,
        `${placement}-${exp.id}`,
    );
}

export function buildHotelSearchUrl({
    city,
    checkin,
    checkout,
    locale,
    placement,
}: {
    city: string;
    checkin?: string;
    checkout?: string;
    locale: ExperienceLocale;
    placement: string;
}): string {
    const lang = locale === "en" ? "en-gb" : locale;
    const dates = checkin && checkout ? `&checkin=${checkin}&checkout=${checkout}` : "";
    const target = `https://www.booking.com/searchresults.${lang}.html?ss=${encodeURIComponent(`${city}, Morocco`)}${dates}`;
    return wrapTravelpayouts(
        target,
        process.env.NEXT_PUBLIC_TPX_HOTELS_CAMPAIGN_ID,
        process.env.NEXT_PUBLIC_TPX_HOTELS_P,
        placement,
    );
}
