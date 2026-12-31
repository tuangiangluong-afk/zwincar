import { NextResponse } from "next/server";
import { extractAdminToken, getAdminFromToken } from "@/lib/admin-auth";
import { createPartner, listPartners, type UpsertPartnerInput } from "@/lib/partner-store";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function requireAdmin(request: Request) {
    const token = extractAdminToken(request);
    if (!token) return null;
    return getAdminFromToken(token);
}

export async function GET(request: Request) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:partners:get:${ip}`, 60, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    const url = new URL(request.url);
    const includeTestSeeds = url.searchParams.get("includeTestSeeds") === "1";

    const partners = await listPartners({ includeTestSeeds });
    return NextResponse.json({ partners });
}

export async function POST(request: Request) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:partners:post:${ip}`, 30, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    let body: Partial<UpsertPartnerInput> = {};
    try {
        body = (await request.json()) as Partial<UpsertPartnerInput>;
    } catch {
        return jsonError("Corps JSON invalide", 400);
    }

    if (!body.name?.trim() || !body.citySlug?.trim() || !body.managerName?.trim() || !body.whatsappPhone?.trim()) {
        return jsonError("Nom d'agence, ville d'origine, gérant et téléphone WhatsApp sont requis", 400);
    }

    try {
        const partner = await createPartner({
            name: body.name,
            citySlug: body.citySlug,
            servedHubs: body.servedHubs,
            managerName: body.managerName,
            whatsappPhone: body.whatsappPhone,
            backupPhone: body.backupPhone,
            email: body.email,
            preferredLang: body.preferredLang === "ar" ? "ar" : "fr",
            status: body.status || "onboarding",
            deliveryFees: Array.isArray(body.deliveryFees) ? body.deliveryFees : [],
            defaultRates: Array.isArray(body.defaultRates) ? body.defaultRates : [],
            depositStandardMad: body.depositStandardMad ?? null,
            acceptsZeroDeposit: Boolean(body.acceptsZeroDeposit),
            pisteAllowed: Boolean(body.pisteAllowed),
            pisteNotes: body.pisteNotes || "",
            bankDetails: body.bankDetails || "",
            internalNotes: body.internalNotes || "",
        });
        return NextResponse.json({ partner }, { status: 201 });
    } catch (err) {
        return jsonError(err instanceof Error ? err.message : "Erreur création partenaire", 500);
    }
}
