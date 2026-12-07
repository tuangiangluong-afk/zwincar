import React from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, AlertTriangle, Info, HelpCircle, ShieldCheck, Calendar } from "lucide-react";
import Header from "@/components/Header";
import { Footer } from "@/components/Footer";
import SchemaJSON from "@/components/SchemaJSON";
import MarkdownContent from "@/components/MarkdownContent";
import GuideLanguageLinks from "@/components/guides/GuideLanguageLinks";
import ExperiencesBlock from "@/components/ExperiencesBlock";
import { guideWantsExperiences } from "@/lib/experiences";
import { MOROCCAN_HUBS, VEHICLE_FLEET, SOCIAL_SAME_AS } from "@/lib/morocco-data";
import { PURCHASE_INTENTS } from "@/lib/intent-data";
import { clampTitle, clampDescription } from "@/lib/seo-meta";
import { SITE_URL, getGuide, guideHreflang, guideLocalePaths, guidePath, guidesIndexPath } from "@/lib/guide-i18n";
import type { MoroccoGuide } from "@/data/morocco-guides";

export type GuideLocale = "es" | "nl";

const T = {
    es: {
        notFound: "Guía no encontrada | ZwinCar",
        titleSuffix: "Guía Marruecos",
        home: "Inicio",
        guides: "Guías",
        back: "Volver a todas las guías",
        published: "Publicado el",
        updated: "Actualizado el",
        keyTakeaway: "Respuesta directa",
        toc: "Índice",
        faqKicker: "Preguntas frecuentes",
        faqTitle: (t: string) => `Preguntas frecuentes: ${t}`,
        ctaBadge: "Opción fianza 0 €",
        ctaTitle: "Alquila directamente a agencias locales verificadas en Marruecos",
        ctaText: "Sin bloqueo en tarjeta de crédito. Tarjeta de débito y efectivo aceptados, entrega gratuita en el aeropuerto.",
        ctaButton: "Comparar coches y reservar (20 % de anticipo)",
        hubs: "Puntos de recogida:",
        vehicles: "Vehículos recomendados:",
        perDay: "€/día",
        dateLocale: "es-ES",
    },
    nl: {
        notFound: "Gids niet gevonden | ZwinCar",
        titleSuffix: "Marokko-gids",
        home: "Home",
        guides: "Gidsen",
        back: "Terug naar alle gidsen",
        published: "Gepubliceerd op",
        updated: "Bijgewerkt op",
        keyTakeaway: "Kort antwoord",
        toc: "Inhoud",
        faqKicker: "Veelgestelde vragen",
        faqTitle: (t: string) => `Veelgestelde vragen: ${t}`,
        ctaBadge: "Optie 0 € borg",
        ctaTitle: "Huur rechtstreeks bij gecontroleerde lokale verhuurders in Marokko",
        ctaText: "Geen blokkering op je creditcard. Betaalpas en contant geld geaccepteerd, gratis levering op de luchthaven.",
        ctaButton: "Vergelijk auto's en boek (20 % aanbetaling)",
        hubs: "Ophaalpunten:",
        vehicles: "Aanbevolen auto's:",
        perDay: "€/dag",
        dateLocale: "nl-NL",
    },
} as const;

function formatDate(dateStr: string, locale: GuideLocale) {
    const d = new Date(dateStr);
    return Number.isNaN(d.getTime())
        ? dateStr
        : d.toLocaleDateString(T[locale].dateLocale, { day: "numeric", month: "long", year: "numeric" });
}

export function localizedGuideMetadata(locale: GuideLocale, slug: string): Metadata {
    const guide = getGuide(locale, slug);
    if (!guide) return { title: T[locale].notFound };
    const url = `${SITE_URL}${guidePath(locale, guide.slug)}`;
    const fullTitle = `${guide.shortTitle} • ${T[locale].titleSuffix} | ZwinCar`;
    const title = clampTitle(fullTitle.length <= 58 ? fullTitle : `${guide.shortTitle} | ZwinCar`, 58);
    return {
        title,
        description: clampDescription(guide.metaDescription),
        alternates: { canonical: url, languages: guideHreflang(locale, guide.slug) },
        openGraph: {
            title: guide.title,
            description: clampDescription(guide.metaDescription),
            url,
            locale: locale === "es" ? "es_ES" : "nl_NL",
            images: [{ url: guide.heroImage, width: 1200, height: 630 }],
            type: "article",
            publishedTime: guide.publishedAt,
            modifiedTime: guide.updatedAt,
            authors: [guide.author.name],
        },
        twitter: {
            card: "summary_large_image",
            title: guide.title,
            description: clampDescription(guide.metaDescription),
            images: [guide.heroImage],
        },
    };
}

export default function LocalizedGuideArticle({ locale, guide }: { locale: GuideLocale; guide: MoroccoGuide }) {
    const t = T[locale];
    const url = `${SITE_URL}${guidePath(locale, guide.slug)}`;
    const relatedHubs = MOROCCAN_HUBS.filter((h) => guide.relatedHubs.includes(h.slug));
    const relatedVehicles = VEHICLE_FLEET.filter((v) => guide.relatedVehicles.includes(v.id));
    const mainHub = relatedHubs[0]?.slug ?? "marrakech";
    const noDepositSlug = PURCHASE_INTENTS.find((i) => i.id === "sans-caution")?.slugs[locale];
    const ctaHref = noDepositSlug ? `/${locale}/${mainHub}/${noDepositSlug}` : `/${locale}/${mainHub}`;

    return (
        <div className="min-h-screen bg-[#FAF7F2] text-slate-900 flex flex-col font-sans">
            <Header locale={locale} localeAlternates={guideLocalePaths(locale, guide.slug)} />

            <SchemaJSON
                schema={{
                    "@context": "https://schema.org",
                    "@type": "Article",
                    inLanguage: locale,
                    headline: guide.title,
                    description: guide.metaDescription,
                    image: guide.heroImage,
                    datePublished: guide.publishedAt,
                    dateModified: guide.updatedAt,
                    author: {
                        "@type": "Person",
                        name: guide.author.name,
                        jobTitle: guide.author.role,
                        description: guide.author.bio,
                        image: guide.author.avatar,
                    },
                    publisher: {
                        "@type": "Organization",
                        name: "ZwinCar Morocco",
                        url: SITE_URL,
                        logo: `${SITE_URL}/logo.svg`,
                        sameAs: SOCIAL_SAME_AS,
                    },
                    mainEntityOfPage: { "@type": "WebPage", "@id": url },
                }}
            />
            <SchemaJSON
                schema={{
                    "@context": "https://schema.org",
                    "@type": "BreadcrumbList",
                    itemListElement: [
                        { "@type": "ListItem", position: 1, name: t.home, item: `${SITE_URL}/${locale}` },
                        { "@type": "ListItem", position: 2, name: t.guides, item: `${SITE_URL}${guidesIndexPath(locale)}` },
                        { "@type": "ListItem", position: 3, name: guide.shortTitle, item: url },
                    ],
                }}
            />
            {guide.faqs.length > 0 && (
                <SchemaJSON
                    schema={{
                        "@context": "https://schema.org",
                        "@type": "FAQPage",
                        inLanguage: locale,
                        mainEntity: guide.faqs.map((faq) => ({
                            "@type": "Question",
                            name: faq.question,
                            acceptedAnswer: { "@type": "Answer", text: faq.answer },
                        })),
                    }}
                />
            )}

            <main className="flex-1 pb-16">
                <header className="relative w-full pt-10 pb-12 sm:pt-14 sm:pb-16 bg-white border-b border-[#ECE5D9]">
                    <div className="container mx-auto px-4 max-w-4xl space-y-4">
                        <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                            <Link
                                href={guidesIndexPath(locale)}
                                className="inline-flex items-center gap-1.5 text-slate-500 hover:text-[#C9572C] font-semibold transition"
                            >
                                <ArrowLeft size={14} />
                                <span>{t.back}</span>
                            </Link>
                            <span className="px-3 py-1 rounded-full bg-[#C9572C]/10 text-[#C9572C] font-bold uppercase tracking-wider text-[11px]">
                                {guide.category}
                            </span>
                        </div>

                        <h1 className="text-2xl sm:text-4xl md:text-5xl font-black text-slate-900 tracking-tight leading-tight">
                            {guide.title.length > 70 ? guide.shortTitle : guide.title}
                        </h1>
                        {guide.title.length > 70 && (
                            <p className="text-base sm:text-lg text-slate-600 font-medium mt-2 leading-relaxed">{guide.title}</p>
                        )}

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 font-medium pt-3 border-t border-slate-100">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 border border-slate-200">
                                    <Image src={guide.author.avatar} alt={guide.author.name} width={36} height={36} className="w-9 h-9 object-cover" />
                                </div>
                                <div>
                                    <div className="font-bold text-slate-900">{guide.author.name}</div>
                                    <span className="text-[11px] text-slate-500">{guide.author.role}</span>
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-medium">
                                <Calendar size={13} className="text-slate-400" />
                                <span>
                                    {t.published} {formatDate(guide.publishedAt, locale)}
                                </span>
                                <span>•</span>
                                <span className="text-emerald-700 font-semibold">
                                    {t.updated} {formatDate(guide.updatedAt, locale)}
                                </span>
                                <GuideLanguageLinks locale={locale} slug={guide.slug} />
                            </div>
                        </div>
                    </div>
                </header>

                <div className="container mx-auto px-4 max-w-4xl -mt-6 sm:-mt-8 mb-10">
                    <div className="relative aspect-[21/9] w-full rounded-3xl overflow-hidden shadow-lg border border-[#ECE5D9] bg-slate-100">
                        <Image
                            src={guide.heroImage}
                            alt={guide.shortTitle || guide.title}
                            width={1200}
                            height={514}
                            priority
                            className="w-full h-auto object-cover"
                        />
                    </div>
                </div>

                <div className="container mx-auto px-4 max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-10">
                    <div className="lg:col-span-8 space-y-10">
                        <div className="p-6 rounded-2xl bg-amber-500/10 border-2 border-amber-500/30 space-y-2">
                            <div className="flex items-center gap-2 text-amber-900 font-black text-xs uppercase tracking-wider">
                                <ShieldCheck size={16} className="text-amber-700" />
                                <span>{t.keyTakeaway}</span>
                            </div>
                            <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed">{guide.summaryDirectAnswer}</p>
                        </div>

                        <div className="p-5 rounded-2xl bg-white border border-[#ECE5D9] space-y-3">
                            <div className="text-xs font-black uppercase text-slate-400 tracking-wider">{t.toc}</div>
                            <nav className="space-y-1.5 text-xs sm:text-sm">
                                {guide.sections.map((section, idx) => (
                                    <a
                                        key={section.id}
                                        href={`#${section.id}`}
                                        className="flex items-center gap-2 text-slate-700 hover:text-[#C9572C] transition-colors py-1"
                                    >
                                        <span className="w-5 h-5 rounded-full bg-slate-100 text-[10px] font-bold flex items-center justify-center shrink-0">
                                            {idx + 1}
                                        </span>
                                        <span className="font-medium">{section.heading}</span>
                                    </a>
                                ))}
                            </nav>
                        </div>

                        <div className="space-y-12">
                            {guide.sections.map((section, idx) => (
                                <section key={section.id} id={section.id} className="scroll-mt-24 space-y-4">
                                    <h2 className="text-xl sm:text-2xl font-black text-slate-900 flex items-center gap-3">
                                        <span className="text-[#C9572C]">{idx + 1}.</span>
                                        <span>{section.heading}</span>
                                    </h2>
                                    {section.callout && (
                                        <div
                                            className={`p-4 rounded-xl text-xs sm:text-sm leading-relaxed border font-medium ${
                                                section.callout.type === "warning"
                                                    ? "bg-rose-50 border-rose-200 text-rose-900"
                                                    : section.callout.type === "tip"
                                                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                                                      : "bg-blue-50 border-blue-200 text-blue-900"
                                            }`}
                                        >
                                            <div className="flex items-start gap-2.5">
                                                {section.callout.type === "warning" ? (
                                                    <AlertTriangle size={18} className="text-rose-600 shrink-0 mt-0.5" />
                                                ) : section.callout.type === "tip" ? (
                                                    <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
                                                ) : (
                                                    <Info size={18} className="text-blue-600 shrink-0 mt-0.5" />
                                                )}
                                                <div>{section.callout.text}</div>
                                            </div>
                                        </div>
                                    )}
                                    <MarkdownContent content={section.content} />
                                </section>
                            ))}
                        </div>

                        <div className="rounded-3xl bg-white border border-[#E7DFD5] p-6 sm:p-7 my-10 flex flex-col sm:flex-row items-center sm:items-start gap-5">
                            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden shrink-0 border-2 border-[#FAF7F2] shadow-sm">
                                <Image src={guide.author.avatar} alt={guide.author.name} width={80} height={80} className="w-16 h-16 sm:w-20 sm:h-20 object-cover" />
                            </div>
                            <div className="space-y-2 text-center sm:text-left flex-1">
                                <span className="font-black text-slate-900 text-base">{guide.author.name}</span>
                                <p className="text-xs font-bold text-[#C9572C]">{guide.author.role}</p>
                                {guide.author.bio && <p className="text-xs text-slate-600 leading-relaxed">{guide.author.bio}</p>}
                            </div>
                        </div>

                        {guide.faqs.length > 0 && (
                            <section className="pt-8 border-t border-[#ECE5D9] space-y-6">
                                <div className="flex items-center gap-2 text-[#C9572C] font-bold text-xs uppercase tracking-wider">
                                    <HelpCircle size={16} />
                                    <span>{t.faqKicker}</span>
                                </div>
                                <h2 className="text-2xl font-black text-slate-900">{t.faqTitle(guide.shortTitle)}</h2>
                                <div className="space-y-4">
                                    {guide.faqs.map((faq, i) => (
                                        <div key={i} className="p-5 rounded-2xl bg-white border border-[#ECE5D9] space-y-2">
                                            <h3 className="font-bold text-slate-900 text-sm sm:text-base">{faq.question}</h3>
                                            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        )}
                        {guideWantsExperiences(guide.category) && relatedHubs[0] && (
                            <ExperiencesBlock hubSlug={relatedHubs[0].slug} hubName={relatedHubs[0].name} locale={locale} placement="guide" limit={2} />
                        )}
                    </div>

                    <aside className="lg:col-span-4 space-y-6">
                        <div className="p-6 rounded-3xl bg-slate-900 text-white space-y-4 shadow-xl sticky top-24">
                            <div className="inline-block px-2.5 py-1 rounded-md bg-[#C9572C] text-white text-[10px] font-bold uppercase tracking-wider">
                                {t.ctaBadge}
                            </div>
                            <h3 className="text-lg font-black leading-snug">{t.ctaTitle}</h3>
                            <p className="text-xs text-slate-300 leading-relaxed">{t.ctaText}</p>
                            <Link
                                href={ctaHref}
                                className="block w-full text-center py-3 rounded-xl bg-[#C9572C] hover:bg-[#A8431F] text-white font-bold text-xs transition shadow-md"
                            >
                                {t.ctaButton}
                            </Link>

                            {relatedHubs.length > 0 && (
                                <div className="pt-4 border-t border-slate-800 space-y-2">
                                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{t.hubs}</div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {relatedHubs.map((h) => (
                                            <Link
                                                key={h.slug}
                                                href={`/${locale}/${h.slug}`}
                                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[11px] font-medium transition"
                                            >
                                                {h.name} ({h.airportCode})
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {relatedVehicles.length > 0 && (
                                <div className="pt-4 border-t border-slate-800 space-y-2">
                                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{t.vehicles}</div>
                                    <div className="space-y-2">
                                        {relatedVehicles.map((v) => (
                                            <Link
                                                key={v.id}
                                                href={`/${locale}/${mainHub}/${v.id}`}
                                                className="flex items-center justify-between p-2 rounded-lg bg-slate-800/60 hover:bg-slate-800 text-xs text-slate-300 transition"
                                            >
                                                <span>{v.name}</span>
                                                <span className="font-bold text-[#E58B24]">
                                                    {v.dailyPriceEur}
                                                    {t.perDay}
                                                </span>
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </aside>
                </div>
            </main>

            <Footer locale={locale} />
        </div>
    );
}
