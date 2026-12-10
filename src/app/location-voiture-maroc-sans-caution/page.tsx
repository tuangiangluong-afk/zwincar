import type { Metadata } from "next";
import NoDepositPage, { noDepositMetadata } from "@/components/NoDepositPage";

export const revalidate = 604800;

export const metadata: Metadata = noDepositMetadata("fr");

export default function Page() {
    return <NoDepositPage locale="fr" />;
}
