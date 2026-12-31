import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { extractAdminToken, getAdminFromToken } from "@/lib/admin-auth";
import { getBookingStore } from "@/lib/booking-store";
import { getVendorFromToken, isDemoAgency } from "@/lib/vendor-store";
import { jsonError } from "@/lib/api-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "booking-attachments";
const SIGNED_URL_TTL_SECONDS = 300; // 5 minutes max pour les documents PII (permis, passeports)

function extractVendorToken(request: Request): string | null {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer zwin_vnd_")) {
        return authHeader.substring(7).trim();
    }
    const cookieHeader = request.headers.get("cookie") || "";
    const match = cookieHeader.match(/zwincar_vendor_token=([^;]+)/);
    return match ? match[1].trim() : null;
}

export async function GET(
    request: Request,
    context: { params: Promise<{ ref: string; attachmentId: string }> }
) {
    const { ref, attachmentId } = await context.params;
    const store = getBookingStore();
    const booking = await store.get(ref.toUpperCase());
    if (!booking) return jsonError("Dossier introuvable", 404);

    const attachment = (booking.attachments || []).find((a) => a.id === attachmentId);
    if (!attachment) return jsonError("Pièce jointe introuvable", 404);

    // 1. Vérifier Admin ou Agent Ops
    const adminToken = extractAdminToken(request);
    const admin = adminToken ? getAdminFromToken(adminToken) : null;

    // 2. Sinon vérifier Loueur attribué + flag visibleToVendor
    let allowed = Boolean(admin);
    if (!allowed) {
        const vendorToken = extractVendorToken(request);
        const vendor = vendorToken ? getVendorFromToken(vendorToken) : null;
        if (vendor && !isDemoAgency(vendor.id) && attachment.visibleToVendor && booking.assignedVendor) {
            const idMatch = booking.assignedVendor.id === vendor.id;
            const vPhone = (vendor.dispatchPhone247 || vendor.managerPhone || "").replace(/\D/g, "");
            const aPhone = (booking.assignedVendor.phone || "").replace(/\D/g, "");
            const phoneMatch = Boolean(vPhone && aPhone && vPhone === aPhone);
            const emailMatch = Boolean(
                vendor.managerEmail &&
                    booking.assignedVendor.email &&
                    vendor.managerEmail.toLowerCase() === booking.assignedVendor.email.toLowerCase()
            );
            allowed = idMatch || phoneMatch || emailMatch;
        }
    }

    if (!allowed) return jsonError("Accès refusé à ce document", 403);

    if (!attachment.storagePath) {
        return jsonError("Chemin de stockage manquant", 404);
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return jsonError("Supabase Storage non configuré", 500);

    const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: signed, error } = await sb.storage
        .from(BUCKET)
        .createSignedUrl(attachment.storagePath, SIGNED_URL_TTL_SECONDS);

    if (error || !signed?.signedUrl) {
        return jsonError(`Impossible de générer le lien temporaire : ${error?.message || "erreur"}`, 500);
    }

    const res = NextResponse.redirect(signed.signedUrl, 302);
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    return res;
}
