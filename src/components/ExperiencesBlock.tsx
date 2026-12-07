"use client";

import React from "react";
import { Compass, ExternalLink } from "lucide-react";
import { buildActivityUrl, experiencesForHub, type ExperienceLocale } from "@/lib/experiences";
import { trackAffiliateClick } from "@/lib/gtm";

const LABELS: Record<ExperienceLocale, { title: (h: string) => string; intro: string; cta: string; partner: string }> = {
    fr: {
        title: (h) => `À faire autour de ${h} avec votre voiture`,
        intro: "Quelques activités qu'on recommande, à réserver directement chez notre partenaire. Annulation gratuite sur la plupart d'entre elles.",
        cta: "Voir les dates et prix",
        partner: "Lien partenaire GetYourGuide",
    },
    en: {
        title: (h) => `Things to do around ${h} with your car`,
        intro: "A few activities we recommend, booked directly with our partner. Free cancellation on most of them.",
        cta: "See dates and prices",
        partner: "GetYourGuide partner link",
    },
    es: {
        title: (h) => `Qué hacer cerca de ${h} con tu coche`,
        intro: "Algunas actividades que recomendamos, reservadas directamente con nuestro socio. Cancelación gratuita en la mayoría.",
        cta: "Ver fechas y precios",
        partner: "Enlace de socio GetYourGuide",
    },
    nl: {
        title: (h) => `Wat te doen rond ${h} met je auto`,
        intro: "Een paar activiteiten die we aanraden, direct te boeken bij onze partner. Bij de meeste gratis annuleren.",
        cta: "Data en prijzen bekijken",
        partner: "Partnerlink GetYourGuide",
    },
};

interface Props {
    hubSlug: string;
    hubName: string;
    locale?: ExperienceLocale;
    /** Où le bloc est affiché, pour le suivi (sub_id Travelpayouts et GA4). */
    placement: "voucher" | "hub" | "guide";
    limit?: number;
    className?: string;
}

/** Bloc discret d'activités affiliées : rien si la ville n'a pas d'activité pertinente. */
export default function ExperiencesBlock({ hubSlug, hubName, locale = "fr", placement, limit = 3, className = "" }: Props) {
    const items = experiencesForHub(hubSlug, limit);
    if (items.length === 0) return null;
    const L = LABELS[locale];

    return (
        <section className={`rounded-3xl bg-white border border-[#ECE5D9] p-6 sm:p-8 shadow-sm space-y-4 ${className}`}>
            <div className="flex items-start gap-3">
                <div className="w-10 h-10 shrink-0 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                    <Compass size={20} />
                </div>
                <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900">{L.title(hubName)}</h3>
                    <p className="text-xs text-slate-500">{L.intro}</p>
                </div>
            </div>

            <div className={`grid grid-cols-1 gap-3 ${items.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
                {items.map((item) => (
                    <a
                        key={item.id}
                        href={buildActivityUrl(item, `${placement}-${hubSlug}`)}
                        target="_blank"
                        rel="sponsored nofollow noopener noreferrer"
                        onClick={() => trackAffiliateClick({ provider: "getyourguide", hub: hubSlug, vehicleId: item.id, vehicleName: placement, locale })}
                        className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E7DFD5] hover:border-[#C9572C] transition-all flex flex-col justify-between group"
                    >
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#C9572C] bg-[#C9572C]/10 px-2 py-0.5 rounded-full">
                                    {item.tag[locale]}
                                </span>
                                <span className="text-[11px] text-slate-400">{item.duration[locale]}</span>
                            </div>
                            <h4 className="font-bold text-xs text-slate-900 group-hover:text-[#C9572C] transition-colors leading-snug">
                                {item.title[locale]}
                            </h4>
                        </div>
                        <div className="pt-3 mt-3 border-t border-slate-200/70 flex items-center justify-between text-[11px] font-bold text-slate-700 group-hover:text-[#C9572C]">
                            <span>{L.cta}</span>
                            <ExternalLink size={12} />
                        </div>
                    </a>
                ))}
            </div>
            <p className="text-[10px] text-slate-400">{L.partner}</p>
        </section>
    );
}
