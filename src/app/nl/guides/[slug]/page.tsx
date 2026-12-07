import { notFound, permanentRedirect } from "next/navigation";
import LocalizedGuideArticle, { localizedGuideMetadata } from "@/components/guides/LocalizedGuideArticle";
import { GUIDES_BY_LOCALE, getGuide, guideLocalePaths } from "@/lib/guide-i18n";

export const revalidate = 604800;

export function generateStaticParams() {
    return GUIDES_BY_LOCALE.nl.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    return localizedGuideMetadata("nl", slug);
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    const guide = getGuide("nl", slug);
    if (!guide) {
        // Anciennes URLs /nl/guides/<slug EN> (redirigées vers l'anglais jusqu'en décembre 2026).
        if (getGuide("en", slug)) {
            const paths = guideLocalePaths("en", slug);
            permanentRedirect(paths.nl ?? paths.en!);
        }
        notFound();
    }
    return <LocalizedGuideArticle locale="nl" guide={guide} />;
}
