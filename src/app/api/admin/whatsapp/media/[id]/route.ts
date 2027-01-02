import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAdminFromToken } from "@/lib/admin-auth.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
    request: Request,
    context: { params: Promise<{ id: string }> }
) {
    const cookieStore = await cookies();
    const token = cookieStore.get("zwincar_admin_token")?.value;
    const admin = token ? getAdminFromToken(token) : null;
    const authHeader = request.headers.get("authorization");
    const adminSecret = process.env.ADMIN_JWT_SECRET;
    const isHeaderAuthed = Boolean(
        adminSecret &&
        authHeader &&
        authHeader.replace(/^Bearer\s+/i, "") === adminSecret
    );

    if (!admin && !isHeaderAuthed) {
        return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const { id } = await context.params;
    const mediaId = id.replace(/[^0-9a-zA-Z_-]/g, "");
    if (!mediaId) {
        return NextResponse.json({ error: "ID média invalide" }, { status: 400 });
    }

    const waToken = process.env.WHATSAPP_ACCESS_TOKEN || process.env.WHATSAPP_TOKEN;
    if (!waToken) {
        return NextResponse.json({ error: "WHATSAPP_ACCESS_TOKEN manquant" }, { status: 500 });
    }

    try {
        const metaRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(mediaId)}`, {
            headers: { Authorization: `Bearer ${waToken}` },
        });
        if (!metaRes.ok) {
            return NextResponse.json({ error: "Média introuvable chez Meta" }, { status: 404 });
        }
        const meta = (await metaRes.json()) as { url?: string; mime_type?: string };
        if (!meta.url) {
            return NextResponse.json({ error: "URL média absente" }, { status: 404 });
        }

        const binRes = await fetch(meta.url, { headers: { Authorization: `Bearer ${waToken}` } });
        if (!binRes.ok) {
            return NextResponse.json({ error: "Téléchargement média refusé" }, { status: 502 });
        }

        const contentType = (meta.mime_type || "application/octet-stream").split(";")[0].trim();
        return new Response(binRes.body, {
            status: 200,
            headers: {
                "Content-Type": contentType,
                "Cache-Control": "private, max-age=3600",
            },
        });
    } catch (err) {
        console.error("[WhatsApp Media Proxy]", err);
        return NextResponse.json({ error: "Erreur lecture média" }, { status: 500 });
    }
}
