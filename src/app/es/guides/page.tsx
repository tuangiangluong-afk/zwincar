import LocalizedGuidesIndex, { localizedGuidesIndexMetadata } from "@/components/guides/LocalizedGuidesIndex";

export const revalidate = 604800;

export const metadata = localizedGuidesIndexMetadata("es");

export default function GuidesIndexPage() {
    return <LocalizedGuidesIndex locale="es" />;
}
