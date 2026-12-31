import { NextResponse } from "next/server";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import { extractAdminToken, getAdminFromToken, isSuperAdmin } from "@/lib/admin-auth";
import { getBookingStore } from "@/lib/booking-store";
import type { BookingAttachment } from "@/lib/booking-engine";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "booking-attachments";
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const VALID_CATEGORIES = new Set<BookingAttachment["category"]>([
    "license",
    "passport",
    "flight",
    "voucher",
    "contract",
    "inspection",
    "other",
]);

function requireAdmin(request: Request) {
    const token = extractAdminToken(request);
    if (!token) return null;
    return getAdminFromToken(token);
}

function getStorageClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return null;
    return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function POST(request: Request, context: { params: Promise<{ ref: string }> }) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:attachments:post:${ip}`, 30, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    const { ref } = await context.params;
    const store = getBookingStore();
    const current = await store.get(ref.toUpperCase());
    if (!current) return jsonError("Réservation introuvable", 404);

    let form: FormData;
    try {
        form = await request.formData();
    } catch {
        return jsonError("FormData requis", 400);
    }

    const file = form.get("file");
    if (!(file instanceof File)) return jsonError("Fichier requis", 400);
    if (file.size > MAX_BYTES) return jsonError("Fichier trop volumineux (max 10 Mo)", 400);

    const rawCategory = String(form.get("category") || "other") as BookingAttachment["category"];
    const category: BookingAttachment["category"] = VALID_CATEGORIES.has(rawCategory) ? rawCategory : "other";
    const visibleToVendor = String(form.get("visibleToVendor") ?? "true") !== "false";
    const customName = String(form.get("label") || "").trim();

    const safeFileName = (file.name || "document").replace(/[^a-zA-Z0-9._-]/g, "_");
    const attId = `att_${crypto.randomBytes(6).toString("hex")}`;
    const storagePath = `${current.ref}/${attId}_${safeFileName}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    const sb = getStorageClient();
    let fileUrl = "";
    let savedStoragePath: string | undefined;

    if (sb) {
        // S'assure que le bucket existe
        const { data: buckets } = await sb.storage.listBuckets();
        if (!buckets?.some((b) => b.name === BUCKET)) {
            await sb.storage.createBucket(BUCKET, { public: false });
        }

        const { error: upErr } = await sb.storage.from(BUCKET).upload(storagePath, bytes, {
            contentType: file.type || "application/octet-stream",
            upsert: false,
        });
        if (upErr) {
            return jsonError(`Erreur upload Supabase Storage: ${upErr.message}`, 500);
        }
        savedStoragePath = storagePath;
        // Lien proxy authentifié : génère une URL signée courte (5 min) à chaque consultation
        fileUrl = `/api/attachments/${encodeURIComponent(current.ref)}/${encodeURIComponent(attId)}`;
    } else {
        return jsonError("Supabase Storage non configuré", 500);
    }

    const now = new Date().toISOString();
    const attachment: BookingAttachment = {
        id: attId,
        name: customName || file.name || safeFileName,
        category,
        url: fileUrl,
        storagePath: savedStoragePath,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        visibleToVendor,
        uploadedAt: now,
        uploadedBy: admin.email,
    };

    const next = structuredClone(current);
    next.attachments = [...(next.attachments || []), attachment];
    if (category === "license") {
        next.opsChecklist = { ...(next.opsChecklist || {}), licenseReceived: true };
    }
    if (category === "flight") {
        next.opsChecklist = { ...(next.opsChecklist || {}), flightConfirmed: true };
    }
    next.updatedAt = now;
    next.events = [
        ...(next.events || []),
        {
            at: now,
            type: "attachment_added",
            actor: "admin",
            note: `Pièce jointe ajoutée (${category}) : ${attachment.name}`,
        },
    ];

    const saved = await store.save(next, current.version);
    return NextResponse.json({ attachment, booking: saved }, { status: 201 });
}

export async function PATCH(request: Request, context: { params: Promise<{ ref: string }> }) {
    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    const { ref } = await context.params;
    let body: { attachmentId?: string; visibleToVendor?: boolean } = {};
    try {
        body = (await request.json()) ?? {};
    } catch {
        return jsonError("Corps JSON invalide", 400);
    }

    if (!body.attachmentId || typeof body.visibleToVendor !== "boolean") {
        return jsonError("attachmentId et visibleToVendor (boolean) requis", 400);
    }

    const store = getBookingStore();
    const current = await store.get(ref.toUpperCase());
    if (!current) return jsonError("Réservation introuvable", 404);

    const found = (current.attachments || []).some((a) => a.id === body.attachmentId);
    if (!found) return jsonError("Pièce jointe introuvable", 404);

    const now = new Date().toISOString();
    const next = structuredClone(current);
    next.attachments = (next.attachments || []).map((a) =>
        a.id === body.attachmentId ? { ...a, visibleToVendor: Boolean(body.visibleToVendor) } : a
    );
    next.updatedAt = now;
    next.events = [
        ...(next.events || []),
        {
            at: now,
            type: "attachment_visibility_updated",
            actor: "admin",
            note: `Visibilité loueur (${body.attachmentId}) → ${body.visibleToVendor ? "Visible" : "Interne"}`,
        },
    ];

    const saved = await store.save(next, current.version);
    return NextResponse.json({ booking: saved });
}

export async function DELETE(request: Request, context: { params: Promise<{ ref: string }> }) {
    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);
    if (!isSuperAdmin(admin)) return jsonError("Suppression de pièce jointe réservée au Super Admin", 403);

    const { ref } = await context.params;
    const attachmentId = new URL(request.url).searchParams.get("attachmentId");
    if (!attachmentId) return jsonError("attachmentId requis", 400);

    const store = getBookingStore();
    const current = await store.get(ref.toUpperCase());
    if (!current) return jsonError("Réservation introuvable", 404);

    const target = (current.attachments || []).find((a) => a.id === attachmentId);
    if (!target) return jsonError("Pièce jointe introuvable", 404);

    if (target.storagePath) {
        const sb = getStorageClient();
        if (sb) {
            await sb.storage.from(BUCKET).remove([target.storagePath]);
        }
    }

    const now = new Date().toISOString();
    const next = structuredClone(current);
    next.attachments = (next.attachments || []).filter((a) => a.id !== attachmentId);
    next.updatedAt = now;
    next.events = [
        ...(next.events || []),
        { at: now, type: "attachment_removed", actor: "admin", note: `Pièce jointe supprimée : ${target.name}` },
    ];

    const saved = await store.save(next, current.version);
    return NextResponse.json({ booking: saved });
}
