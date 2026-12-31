import { NextResponse } from "next/server";
import { extractAdminToken, getAdminFromToken, isSuperAdmin } from "@/lib/admin-auth";
import { jsonError } from "@/lib/api-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const token = extractAdminToken(request);
    const admin = token ? getAdminFromToken(token) : null;
    if (!admin) return jsonError("Non authentifié", 401);
    return NextResponse.json({ admin, isSuperAdmin: isSuperAdmin(admin) });
}
