import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { LOCALE_LABELS } from "@/lib/i18n";
import { guideLocalePaths } from "@/lib/guide-i18n";

const READ_IN: Record<Locale, string> = {
    fr: "Lire en français",
    en: "Read in English",
    es: "Leer en español",
    nl: "Lees in het Nederlands",
};

/** Liens vers les autres versions linguistiques du guide (lien interne crawlable + signal hreflang côté page). */
export default function GuideLanguageLinks({ locale, slug }: { locale: Locale; slug: string }) {
    const paths = guideLocalePaths(locale, slug);
    const others = (Object.keys(paths) as Locale[]).filter((l) => l !== locale);
    if (others.length === 0) return null;

    return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
            {others.map((l) => (
                <Link
                    key={l}
                    href={paths[l]!}
                    hrefLang={l}
                    lang={l}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:text-[#C9572C] hover:border-[#C9572C]/40 transition-colors"
                >
                    <span>{LOCALE_LABELS[l].flag}</span>
                    <span>{READ_IN[l]}</span>
                </Link>
            ))}
        </span>
    );
}
