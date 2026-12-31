import { NextResponse } from "next/server";
import { extractAdminToken, getAdminFromToken, isSuperAdmin } from "@/lib/admin-auth";
import { deletePartner, getPartnerById, updatePartner, type UpsertPartnerInput } from "@/lib/partner-store";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function requireAdmin(request: Request) {
    const token = extractAdminToken(request);
    if (!token) return null;
    return getAdminFromToken(token);
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    const { id } = await context.params;
    const partner = await getPartnerById(id);
    if (!partner) return jsonError("Partenaire introuvable", 404);
    return NextResponse.json({ partner });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:partners:patch:${ip}`, 40, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    const { id } = await context.params;
    let body: Partial<UpsertPartnerInput> = {};
    try {
        body = (await request.json()) as Partial<UpsertPartnerInput>;
    } catch {
        return jsonError("Corps JSON invalide", 400);
    }

    try {
        const partner = await updatePartner(id, body);
        return NextResponse.json({ partner });
    } catch (err) {
        return jsonError(err instanceof Error ? err.message : "Erreur mise à jour partenaire", 500);
    }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);
    if (!isSuperAdmin(admin)) return jsonError("Suppression réservée au Super Admin", 403);

    const { id } = await context.params;
    try {
        await deletePartner(id);
        return NextResponse.json({ deleted: true });
    } catch (err) {
        return jsonError(err instanceof Error ? err.message : "Erreur suppression partenaire", 500);
    }
}
