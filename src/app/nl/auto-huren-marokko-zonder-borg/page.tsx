import type { Metadata } from "next";
import NoDepositPage, { noDepositMetadata } from "@/components/NoDepositPage";

export const revalidate = 604800;

export const metadata: Metadata = noDepositMetadata("nl");

export default function Page() {
    return <NoDepositPage locale="nl" />;
}
