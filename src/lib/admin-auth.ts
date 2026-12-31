import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export interface AdminUser {
    id: string;
    email: string;
    name: string;
    role: "super_admin" | "admin" | "ops";
}

const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = { N: 16384, r: 8, p: 1 };
function getAdminSecret(): string {
    const secret = process.env.ADMIN_AUTH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) {
        if (process.env.NODE_ENV === "production") {
            throw new Error("ADMIN_AUTH_SECRET must be set in production");
        }
        // shortcut: dev-only fallback, set ADMIN_AUTH_SECRET on Vercel before launch
        return "zwincar_admin_secret_guard_2026_dev_only";
    }
    return secret;
}

// Compte Super-Admin officiel ZwinCar
const ADMIN_SALT = "admin_salt_locapartoo_2026";
// Hash scrypt de "ZwinAdmin2026!"
const ADMIN_HASH = "2fcf35f771fc2e8b588dc9cd782cd92d694dccf2e07cb72810588ee01bfa6576afbf3e02edf067da1503ee12e4695147be9e493a92bab7ab0f2fb8c33004d299";

export function isSuperAdmin(admin: AdminUser | null | undefined): boolean {
    return Boolean(admin && admin.role === "super_admin");
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
    const s = salt || randomBytes(16).toString("hex");
    const derived = scryptSync(password, s, SCRYPT_KEYLEN, SCRYPT_COST).toString("hex");
    return { hash: derived, salt: s };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
    const derived = scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_COST);
    const expected = Buffer.from(storedHash, "hex");
    return derived.length === expected.length && timingSafeEqual(derived, expected);
}

interface EnvTeamAccount {
    email: string;
    password: string;
    name?: string;
    role?: "super_admin" | "admin" | "ops";
}

function loadEnvTeamAccounts(): EnvTeamAccount[] {
    const raw = (process.env.ADMIN_TEAM_ACCOUNTS || "").trim();
    if (!raw) return [];
    if (raw.startsWith("[")) {
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }
    return raw
        .split(";")
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry): EnvTeamAccount => {
            const [email, password, role, name] = entry.split(":");
            const parsedRole: EnvTeamAccount["role"] =
                role === "super_admin" || role === "admin" ? role : "ops";
            return {
                email: (email || "").trim(),
                password: (password || "").trim(),
                role: parsedRole,
                name: (name || "").trim() || email,
            };
        })
        .filter((a) => a.email && a.password);
}

export async function authenticateAdmin(emailPlain: string, passwordPlain: string): Promise<{ admin: AdminUser; token: string } | null> {
    const cleanEmail = emailPlain.trim().toLowerCase();

    // 1. Compte Super-Admin principal
    if (cleanEmail === "locapartoo@gmail.com") {
        if (!verifyPassword(passwordPlain, ADMIN_SALT, ADMIN_HASH)) {
            return null;
        }
        const admin: AdminUser = {
            id: "adm-locapartoo",
            email: "locapartoo@gmail.com",
            name: "Admin Principal ZwinCar",
            role: "super_admin",
        };
        return { admin, token: createAdminSession(admin) };
    }

    // 2. Comptes collaborateurs configurés via env ADMIN_TEAM_ACCOUNTS
    for (const acc of loadEnvTeamAccounts()) {
        if (acc.email.trim().toLowerCase() !== cleanEmail) continue;
        const a = Buffer.from(passwordPlain, "utf8");
        const b = Buffer.from(acc.password, "utf8");
        if (a.length === b.length && timingSafeEqual(a, b)) {
            const admin: AdminUser = {
                id: `adm-env-${cleanEmail.replace(/[^a-z0-9]/g, "_")}`,
                email: cleanEmail,
                name: acc.name || cleanEmail,
                role: acc.role === "super_admin" || acc.role === "admin" ? acc.role : "ops",
            };
            return { admin, token: createAdminSession(admin) };
        }
    }

    // 3. Comptes collaborateurs persistés dans Supabase `public.admin_users`
    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (sbUrl && sbKey) {
        try {
            const headers: Record<string, string> = sbKey.startsWith("sb_secret_")
                ? { apikey: sbKey }
                : { apikey: sbKey, Authorization: `Bearer ${sbKey}` };
            const res = await fetch(
                `${sbUrl}/rest/v1/admin_users?email=eq.${encodeURIComponent(cleanEmail)}&active=eq.true&select=*&limit=1`,
                { headers, cache: "no-store" }
            );
            if (res.ok) {
                const rows = (await res.json()) as Array<{
                    id: string;
                    email: string;
                    name: string;
                    role: "super_admin" | "admin" | "ops";
                    password_hash: string;
                    salt: string;
                }>;
                const row = rows[0];
                if (row && verifyPassword(passwordPlain, row.salt, row.password_hash)) {
                    const admin: AdminUser = {
                        id: row.id,
                        email: row.email,
                        name: row.name,
                        role: row.role || "ops",
                    };
                    return { admin, token: createAdminSession(admin) };
                }
            }
        } catch {
            // Table admin_users absente : ignore proprement
        }
    }

    return null;
}

export { hashPassword as hashAdminPassword };

export function createAdminSession(admin: AdminUser): string {
    const expiresAt = Date.now() + 14 * 86_400_000; // 14 jours
    const payloadB64 = Buffer.from(JSON.stringify({ admin, expiresAt }), "utf8").toString("base64url");
    const sig = createHmac("sha256", getAdminSecret()).update(payloadB64).digest("base64url");
    return `zwin_adm_${payloadB64}.${sig}`;
}

export function getAdminFromToken(token: string): AdminUser | null {
    if (!token || !token.startsWith("zwin_adm_") || !token.includes(".")) {
        return null;
    }

    const raw = token.slice("zwin_adm_".length);
    const dotIdx = raw.indexOf(".");
    const payloadB64 = raw.slice(0, dotIdx);
    const sig = raw.slice(dotIdx + 1);

    const expectedSig = createHmac("sha256", getAdminSecret()).update(payloadB64).digest("base64url");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");

    if (a.length !== b.length || !timingSafeEqual(a, b)) {
        return null;
    }

    try {
        const decoded = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
            admin: AdminUser;
            expiresAt: number;
        };

        if (decoded.expiresAt > Date.now() && decoded.admin?.email) {
            return decoded.admin;
        }
    } catch {
        return null;
    }

    return null;
}

/** Extracts admin token from Authorization header or cookie. */
export function extractAdminToken(request: Request): string | null {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
        return authHeader.substring(7).trim();
    }
    const cookieHeader = request.headers.get("cookie") || "";
    const match = cookieHeader.match(/zwincar_admin_token=([^;]+)/);
    return match ? match[1].trim() : null;
}
