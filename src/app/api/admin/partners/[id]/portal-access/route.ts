import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { extractAdminToken, getAdminFromToken, isSuperAdmin } from "@/lib/admin-auth";
import { setPartnerPortalPassword } from "@/lib/partner-store";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:partner-portal:${ip}`, 20, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const token = extractAdminToken(request);
    const admin = token ? getAdminFromToken(token) : null;
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);
    if (!isSuperAdmin(admin)) return jsonError("Réservé au Super Admin", 403);

    const { id } = await context.params;
    let body: { password?: string } = {};
    try {
        body = (await request.json()) ?? {};
    } catch {
        // optionnel
    }

    const generated =
        typeof body.password === "string" && body.password.trim().length >= 8
            ? body.password.trim()
            : `Zwin-${randomBytes(4).toString("hex").toUpperCase()}!`;

    try {
        const partner = await setPartnerPortalPassword(id, generated);
        return NextResponse.json({
            partner,
            credentials: {
                loginUrl: "https://zwincar.com/vendor/login",
                identifier: partner.email || partner.whatsappPhone,
                whatsappPhone: partner.whatsappPhone,
                password: generated,
            },
        });
    } catch (err) {
        return jsonError(err instanceof Error ? err.message : "Erreur création accès portail", 500);
    }
}
