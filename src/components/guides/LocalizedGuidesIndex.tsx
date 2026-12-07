import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import Header from "@/components/Header";
import { Footer } from "@/components/Footer";
import SchemaJSON from "@/components/SchemaJSON";
import GuidesGridWithPagination from "@/components/GuidesGridWithPagination";
import { clampTitle, clampDescription } from "@/lib/seo-meta";
import { GUIDES_BY_LOCALE, SITE_URL, guidesIndexHreflang, guidesIndexPath } from "@/lib/guide-i18n";
import type { GuideLocale } from "@/components/guides/LocalizedGuideArticle";

const T = {
    es: {
        title: "Guías para conducir en Marruecos • Alquiler de coche | ZwinCar",
        description:
            "Guías prácticas para alquilar un coche en Marruecos: aeropuertos (Marrakech, Agadir, Casablanca, Tánger, Fez, Rabat, Ouarzazate), fianza sin tarjeta de crédito y seguros.",
        kicker: "Experiencia local y seguridad vial",
        h1a: "Guías para alquilar y conducir",
        h1b: "en Marruecos (2026)",
        intro: "Recogida en el aeropuerto, fianza sin tarjeta de crédito, seguros y rutas: lo que hay que saber antes de llegar.",
        home: "Inicio",
        guides: "Guías de Marruecos",
    },
    nl: {
        title: "Autorijden in Marokko • Gidsen autohuur | ZwinCar",
        description:
            "Praktische gidsen voor autohuur in Marokko: luchthavens (Marrakech, Agadir, Casablanca, Tanger, Fez, Rabat, Ouarzazate), borg zonder creditcard en verzekering.",
        kicker: "Lokale kennis & verkeersveiligheid",
        h1a: "Gidsen voor autohuur",
        h1b: "en autorijden in Marokko (2026)",
        intro: "Ophalen op de luchthaven, borg zonder creditcard, verzekering en routes: wat je moet weten vóór je landt.",
        home: "Home",
        guides: "Marokko-gidsen",
    },
} as const;

export function localizedGuidesIndexMetadata(locale: GuideLocale): Metadata {
    return {
        title: clampTitle(T[locale].title),
        description: clampDescription(T[locale].description),
        alternates: { canonical: `${SITE_URL}${guidesIndexPath(locale)}`, languages: guidesIndexHreflang() },
    };
}

export default function LocalizedGuidesIndex({ locale }: { locale: GuideLocale }) {
    const t = T[locale];
    // Uniquement les champs de carte : évite d'envoyer le contenu complet des guides au client.
    const cards = GUIDES_BY_LOCALE[locale].map(({ sections: _s, faqs: _f, summaryDirectAnswer: _a, ...card }) => card);
    return (
        <div className="min-h-screen bg-[#FAF7F2] text-slate-900 flex flex-col font-sans">
            <Header locale={locale} />
            <SchemaJSON
                schema={{
                    "@context": "https://schema.org",
                    "@type": "BreadcrumbList",
                    itemListElement: [
                        { "@type": "ListItem", position: 1, name: t.home, item: `${SITE_URL}/${locale}` },
                        { "@type": "ListItem", position: 2, name: t.guides, item: `${SITE_URL}${guidesIndexPath(locale)}` },
                    ],
                }}
            />
            <main className="flex-1">
                <section className="py-14 sm:py-20 border-b border-[#ECE5D9] bg-gradient-to-b from-[#FAF7F2] to-white">
                    <div className="container mx-auto px-4 max-w-5xl text-center space-y-4">
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#C9572C]/10 border border-[#C9572C]/20 text-[#C9572C] text-xs font-bold tracking-wide uppercase">
                            <BookOpen size={14} />
                            <span>{t.kicker}</span>
                        </div>
                        <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight leading-tight">
                            {t.h1a} <br className="hidden sm:inline" />
                            <span className="text-[#C9572C]">{t.h1b}</span>
                        </h1>
                        <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">{t.intro}</p>
                    </div>
                </section>
                <section className="py-12 sm:py-16">
                    <div className="container mx-auto px-4 max-w-5xl">
                        <GuidesGridWithPagination guides={cards} locale={locale} itemsPerPage={8} />
                    </div>
                </section>
            </main>
            <Footer locale={locale} />
        </div>
    );
}
