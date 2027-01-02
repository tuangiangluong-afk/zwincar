import { NextResponse } from "next/server";
import { extractAdminToken, getAdminFromToken, isSuperAdmin } from "@/lib/admin-auth";
import {
    addCopilotMemoryNote,
    deleteCopilotMemoryNote,
    listCopilotMemoryNotes,
} from "@/lib/copilot-memory";
import { jsonError } from "@/lib/api-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function requireAdmin(request: Request) {
    const token = extractAdminToken(request);
    if (!token) return null;
    return getAdminFromToken(token);
}

export async function GET(request: Request) {
    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);
    const notes = await listCopilotMemoryNotes(100);
    return NextResponse.json({ notes, isSuperAdmin: isSuperAdmin(admin) });
}

export async function POST(request: Request) {
    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);
    if (!isSuperAdmin(admin)) return jsonError("Ajout mémoire Ops réservé au Super Admin", 403);

    let body: { scope?: string; content?: string } = {};
    try {
        body = (await request.json()) ?? {};
    } catch {
        return jsonError("Corps JSON invalide", 400);
    }
    if (!body.content?.trim()) return jsonError("Contenu requis", 400);

    const note = await addCopilotMemoryNote({
        scope: body.scope?.trim() || "global",
        content: body.content.trim(),
        createdBy: admin.email,
    });
    return NextResponse.json({ note }, { status: 201 });
}

export async function DELETE(request: Request) {
    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);
    if (!isSuperAdmin(admin)) return jsonError("Suppression mémoire réservée au Super Admin", 403);

    const id = new URL(request.url).searchParams.get("id");
    if (!id) return jsonError("id requis", 400);
    await deleteCopilotMemoryNote(id);
    return NextResponse.json({ deleted: true });
}
