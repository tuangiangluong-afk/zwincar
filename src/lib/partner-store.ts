/**
 * Store persistant des agences partenaires ZwinCar (Supabase `public.agencies` + fallback mémoire).
 *
 * Gère :
 *  - ville d'origine (`citySlug`) et hubs couverts (`servedHubs`)
 *  - matrice des frais de livraison / restitution par ville (`deliveryFees`)
 *  - tarifs NET journaliers de référence par modèle/catégorie (`defaultRates`)
 *  - politiques caution / 0 € caution / pistes (`depositStandardMad`, `acceptsZeroDeposit`, `pisteAllowed`)
 *  - synchronisation avec les comptes portail loueur (`/vendor/dashboard`)
 */

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { listAllVendorAgencies } from "./vendor-store.ts";

const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = { N: 16384, r: 8, p: 1 };

function hashPortalPassword(password: string, salt?: string): { hash: string; salt: string } {
    const s = salt || randomBytes(16).toString("hex");
    const derived = scryptSync(password, s, SCRYPT_KEYLEN, SCRYPT_COST).toString("hex");
    return { hash: derived, salt: s };
}

function verifyPortalPassword(password: string, salt: string, storedHash: string): boolean {
    const derived = scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_COST);
    const expected = Buffer.from(storedHash, "hex");
    return derived.length === expected.length && timingSafeEqual(derived, expected);
}

export interface PartnerDeliveryFee {
    citySlug: string;
    deliveryMad: number;
    returnMad: number;
    notes?: string;
}

export interface PartnerDefaultRate {
    category: string;
    dailyNetMad: number;
}

export interface PartnerProfile {
    id: string;
    name: string;
    citySlug: string;
    servedHubs: string[];
    managerName: string;
    whatsappPhone: string;
    backupPhone?: string | null;
    email?: string | null;
    preferredLang: "fr" | "ar";
    status: "active" | "onboarding" | "suspended";
    reliabilityScore: number;
    totalBookingsHandled: number;
    deliveryFees: PartnerDeliveryFee[];
    defaultRates: PartnerDefaultRate[];
    depositStandardMad?: number | null;
    acceptsZeroDeposit: boolean;
    pisteAllowed: boolean;
    pisteNotes?: string;
    bankDetails?: string;
    internalNotes?: string;
    hasPortalAccess?: boolean;
    createdAt: string;
    source: "supabase" | "memory";
}

interface PartnerOpsMeta {
    servedHubs?: string[];
    preferredLang?: "fr" | "ar";
    deliveryFees?: PartnerDeliveryFee[];
    defaultRates?: PartnerDefaultRate[];
    depositStandardMad?: number | null;
    acceptsZeroDeposit?: boolean;
    pisteAllowed?: boolean;
    pisteNotes?: string;
    bankDetails?: string;
    internalNotes?: string;
    portalPasswordHash?: string;
    portalSalt?: string;
}

const META_PREFIX = "ZWINCAR_OPS_V1:";

function encodeOpsMeta(meta: PartnerOpsMeta): string {
    return `${META_PREFIX}${JSON.stringify(meta)}`;
}

function decodeOpsMeta(raw: string | null | undefined): PartnerOpsMeta {
    if (!raw || typeof raw !== "string") return {};
    if (raw.startsWith(META_PREFIX)) {
        try {
            return JSON.parse(raw.slice(META_PREFIX.length)) as PartnerOpsMeta;
        } catch {
            return {};
        }
    }
    return { bankDetails: raw };
}

function getSupabaseRestConfig(): { url: string; headers: Record<string, string> } | null {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return null;
    const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...(key.startsWith("sb_secret_")
            ? { apikey: key }
            : { apikey: key, Authorization: `Bearer ${key}` }),
    };
    return { url, headers };
}

interface SupabaseAgencyRow {
    id: string;
    name: string;
    city_slug: string;
    manager_name: string;
    whatsapp_phone: string;
    backup_phone?: string | null;
    email?: string | null;
    reliability_score?: number | null;
    total_bookings_handled?: number | null;
    status: "active" | "onboarding" | "suspended";
    rib_bank_details?: string | null;
    created_at: string;
}

function rowToPartner(row: SupabaseAgencyRow): PartnerProfile {
    const meta = decodeOpsMeta(row.rib_bank_details);
    const citySlug = (row.city_slug || "marrakech").toLowerCase();
    const served = Array.isArray(meta.servedHubs) && meta.servedHubs.length > 0 ? meta.servedHubs : [citySlug];
    return {
        id: row.id,
        name: row.name,
        citySlug,
        servedHubs: served,
        managerName: row.manager_name,
        whatsappPhone: row.whatsapp_phone,
        backupPhone: row.backup_phone ?? null,
        email: row.email ?? null,
        preferredLang: meta.preferredLang === "ar" ? "ar" : "fr",
        status: row.status || "onboarding",
        reliabilityScore: Number(row.reliability_score ?? 5),
        totalBookingsHandled: Number(row.total_bookings_handled ?? 0),
        deliveryFees: Array.isArray(meta.deliveryFees) ? meta.deliveryFees : [],
        defaultRates: Array.isArray(meta.defaultRates) ? meta.defaultRates : [],
        depositStandardMad: meta.depositStandardMad ?? null,
        acceptsZeroDeposit: Boolean(meta.acceptsZeroDeposit),
        pisteAllowed: Boolean(meta.pisteAllowed),
        pisteNotes: meta.pisteNotes || "",
        bankDetails: meta.bankDetails || "",
        internalNotes: meta.internalNotes || "",
        hasPortalAccess: Boolean(meta.portalPasswordHash && meta.portalSalt),
        createdAt: row.created_at || new Date().toISOString(),
        source: "supabase",
    };
}

const DEMO_TEST_EMAILS = new Set([
    "contact@atlasdrive-marrakech.ma",
    "youssef.atlas@test-verif.ma",
    "yassine.prime@test-bilingual.ma",
]);

export function isTestSeedAgency(p: { email?: string | null; whatsappPhone?: string }): boolean {
    if (p.email && DEMO_TEST_EMAILS.has(p.email.toLowerCase())) return true;
    const digits = (p.whatsappPhone || "").replace(/\D/g, "");
    return digits === "212600000000" || digits === "212611223344" || digits === "212677889900";
}

export async function listPartners(options?: { includeTestSeeds?: boolean }): Promise<PartnerProfile[]> {
    const cfg = getSupabaseRestConfig();
    const results: PartnerProfile[] = [];
    const seenPhones = new Set<string>();

    if (cfg) {
        try {
            const res = await fetch(`${cfg.url}/rest/v1/agencies?select=*&order=created_at.desc&limit=200`, {
                headers: cfg.headers,
                cache: "no-store",
            });
            if (res.ok) {
                const rows = (await res.json()) as SupabaseAgencyRow[];
                for (const row of rows) {
                    const partner = rowToPartner(row);
                    if (!options?.includeTestSeeds && isTestSeedAgency(partner)) continue;
                    results.push(partner);
                    const digits = partner.whatsappPhone.replace(/\D/g, "");
                    if (digits) seenPhones.add(digits);
                }
            }
        } catch (err) {
            console.warn("[partner-store] Supabase listPartners failed:", err);
        }
    }

    // Complète avec les agences non-démo du vendor-store mémoire (si non présentes dans Supabase)
    for (const v of listAllVendorAgencies()) {
        if (v.id === "vnd-atlas-drive" || v.id === "vnd-locapartoo-marrakech") continue;
        const digits = (v.managerPhone || "").replace(/\D/g, "");
        if (digits && seenPhones.has(digits)) continue;
        results.push({
            id: v.id,
            name: v.agencyName,
            citySlug: v.cityHub.toLowerCase(),
            servedHubs: v.servedHubs || [v.cityHub.toLowerCase()],
            managerName: v.managerName,
            whatsappPhone: v.dispatchPhone247 || v.managerPhone,
            backupPhone: null,
            email: v.managerEmail && !v.managerEmail.endsWith(".local") ? v.managerEmail : null,
            preferredLang: v.preferredLang === "ar" ? "ar" : "fr",
            status: v.status,
            reliabilityScore: 5,
            totalBookingsHandled: 0,
            deliveryFees: [],
            defaultRates: [],
            depositStandardMad: null,
            acceptsZeroDeposit: false,
            pisteAllowed: false,
            pisteNotes: "",
            bankDetails: "",
            internalNotes: "",
            createdAt: v.createdAt,
            source: "memory",
        });
    }

    return results;
}

export async function getPartnerById(id: string): Promise<PartnerProfile | null> {
    const all = await listPartners({ includeTestSeeds: true });
    return all.find((p) => p.id === id) || null;
}

export interface UpsertPartnerInput {
    name: string;
    citySlug: string;
    servedHubs?: string[];
    managerName: string;
    whatsappPhone: string;
    backupPhone?: string | null;
    email?: string | null;
    preferredLang?: "fr" | "ar";
    status?: "active" | "onboarding" | "suspended";
    deliveryFees?: PartnerDeliveryFee[];
    defaultRates?: PartnerDefaultRate[];
    depositStandardMad?: number | null;
    acceptsZeroDeposit?: boolean;
    pisteAllowed?: boolean;
    pisteNotes?: string;
    bankDetails?: string;
    internalNotes?: string;
}

export async function createPartner(input: UpsertPartnerInput): Promise<PartnerProfile> {
    const cfg = getSupabaseRestConfig();
    if (!cfg) throw new Error("Supabase non configuré (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)");

    const meta: PartnerOpsMeta = {
        servedHubs: input.servedHubs?.length ? input.servedHubs : [input.citySlug.toLowerCase()],
        preferredLang: input.preferredLang || "fr",
        deliveryFees: input.deliveryFees || [],
        defaultRates: input.defaultRates || [],
        depositStandardMad: input.depositStandardMad ?? null,
        acceptsZeroDeposit: Boolean(input.acceptsZeroDeposit),
        pisteAllowed: Boolean(input.pisteAllowed),
        pisteNotes: input.pisteNotes || "",
        bankDetails: input.bankDetails || "",
        internalNotes: input.internalNotes || "",
    };

    const res = await fetch(`${cfg.url}/rest/v1/agencies`, {
        method: "POST",
        headers: { ...cfg.headers, Prefer: "return=representation" },
        body: JSON.stringify({
            name: input.name.trim(),
            city_slug: input.citySlug.trim().toLowerCase(),
            manager_name: input.managerName.trim(),
            whatsapp_phone: input.whatsappPhone.trim(),
            backup_phone: input.backupPhone?.trim() || null,
            email: input.email?.trim() || null,
            status: input.status || "onboarding",
            rib_bank_details: encodeOpsMeta(meta),
        }),
    });
    const data = await res.json();
    if (!res.ok || !Array.isArray(data) || !data[0]) {
        throw new Error((data as { message?: string })?.message || "Erreur création partenaire Supabase");
    }
    return rowToPartner(data[0] as SupabaseAgencyRow);
}

export async function updatePartner(id: string, input: Partial<UpsertPartnerInput>): Promise<PartnerProfile> {
    const cfg = getSupabaseRestConfig();
    if (!cfg) throw new Error("Supabase non configuré");

    const existing = await getPartnerById(id);
    if (!existing) throw new Error("Partenaire introuvable");

    const existingRow = await getSupabaseAgencyRowById(id);
    const existingMeta = decodeOpsMeta(existingRow?.rib_bank_details);

    const nextMeta: PartnerOpsMeta = {
        servedHubs: input.servedHubs ?? existing.servedHubs,
        preferredLang: input.preferredLang ?? existing.preferredLang,
        deliveryFees: input.deliveryFees ?? existing.deliveryFees,
        defaultRates: input.defaultRates ?? existing.defaultRates,
        depositStandardMad:
            input.depositStandardMad !== undefined ? input.depositStandardMad : existing.depositStandardMad,
        acceptsZeroDeposit:
            input.acceptsZeroDeposit !== undefined ? input.acceptsZeroDeposit : existing.acceptsZeroDeposit,
        pisteAllowed: input.pisteAllowed !== undefined ? input.pisteAllowed : existing.pisteAllowed,
        pisteNotes: input.pisteNotes !== undefined ? input.pisteNotes : existing.pisteNotes,
        bankDetails: input.bankDetails !== undefined ? input.bankDetails : existing.bankDetails,
        internalNotes: input.internalNotes !== undefined ? input.internalNotes : existing.internalNotes,
        portalPasswordHash: existingMeta.portalPasswordHash,
        portalSalt: existingMeta.portalSalt,
    };

    const patchBody: Record<string, unknown> = {
        rib_bank_details: encodeOpsMeta(nextMeta),
    };
    if (input.name !== undefined) patchBody.name = input.name.trim();
    if (input.citySlug !== undefined) patchBody.city_slug = input.citySlug.trim().toLowerCase();
    if (input.managerName !== undefined) patchBody.manager_name = input.managerName.trim();
    if (input.whatsappPhone !== undefined) patchBody.whatsapp_phone = input.whatsappPhone.trim();
    if (input.backupPhone !== undefined) patchBody.backup_phone = input.backupPhone?.trim() || null;
    if (input.email !== undefined) patchBody.email = input.email?.trim() || null;
    if (input.status !== undefined) patchBody.status = input.status;

    const res = await fetch(`${cfg.url}/rest/v1/agencies?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { ...cfg.headers, Prefer: "return=representation" },
        body: JSON.stringify(patchBody),
    });
    const data = await res.json();
    if (!res.ok || !Array.isArray(data) || !data[0]) {
        throw new Error((data as { message?: string })?.message || "Erreur mise à jour partenaire");
    }
    return rowToPartner(data[0] as SupabaseAgencyRow);
}

export async function deletePartner(id: string): Promise<void> {
    const cfg = getSupabaseRestConfig();
    if (!cfg) throw new Error("Supabase non configuré");
    const res = await fetch(`${cfg.url}/rest/v1/agencies?id=eq.${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: cfg.headers,
    });
    if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(data.message || "Erreur suppression partenaire");
    }
}

async function getSupabaseAgencyRowById(id: string): Promise<SupabaseAgencyRow | null> {
    const cfg = getSupabaseRestConfig();
    if (!cfg) return null;
    try {
        const res = await fetch(`${cfg.url}/rest/v1/agencies?id=eq.${encodeURIComponent(id)}&select=*&limit=1`, {
            headers: cfg.headers,
            cache: "no-store",
        });
        if (!res.ok) return null;
        const rows = (await res.json()) as SupabaseAgencyRow[];
        return rows[0] || null;
    } catch {
        return null;
    }
}

/**
 * Définit ou réinitialise le mot de passe du portail loueur (/vendor/login) pour un partenaire Supabase.
 * Survit aux redémarrages / déploiements Vercel.
 */
export async function setPartnerPortalPassword(id: string, plainPassword: string): Promise<PartnerProfile> {
    const cfg = getSupabaseRestConfig();
    if (!cfg) throw new Error("Supabase non configuré");
    if (plainPassword.length < 8) throw new Error("Mot de passe trop court (8 caractères min.)");

    const row = await getSupabaseAgencyRowById(id);
    if (!row) throw new Error("Partenaire introuvable dans Supabase");

    const meta = decodeOpsMeta(row.rib_bank_details);
    const { hash, salt } = hashPortalPassword(plainPassword);
    meta.portalPasswordHash = hash;
    meta.portalSalt = salt;

    const res = await fetch(`${cfg.url}/rest/v1/agencies?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { ...cfg.headers, Prefer: "return=representation" },
        body: JSON.stringify({ rib_bank_details: encodeOpsMeta(meta) }),
    });
    const data = await res.json();
    if (!res.ok || !Array.isArray(data) || !data[0]) {
        throw new Error((data as { message?: string })?.message || "Erreur enregistrement mot de passe portail");
    }
    return rowToPartner(data[0] as SupabaseAgencyRow);
}

/**
 * Authentifie un partenaire persisté dans Supabase `public.agencies` par email, téléphone WhatsApp ou ID.
 */
export async function authenticateSupabasePartner(
    identifier: string,
    plainPassword: string
): Promise<PartnerProfile | null> {
    const cfg = getSupabaseRestConfig();
    if (!cfg) return null;

    const cleanId = identifier.trim().toLowerCase();
    const cleanPhone = identifier.replace(/\D/g, "");

    try {
        const res = await fetch(`${cfg.url}/rest/v1/agencies?select=*&limit=200`, {
            headers: cfg.headers,
            cache: "no-store",
        });
        if (!res.ok) return null;
        const rows = (await res.json()) as SupabaseAgencyRow[];

        const match = rows.find((r) => {
            if (r.status === "suspended") return false;
            const emailMatch = Boolean(r.email && r.email.trim().toLowerCase() === cleanId);
            const phoneDigits = (r.whatsapp_phone || "").replace(/\D/g, "");
            const phoneMatch = Boolean(cleanPhone.length >= 8 && phoneDigits && phoneDigits === cleanPhone);
            const idMatch = r.id.toLowerCase() === cleanId;
            return emailMatch || phoneMatch || idMatch;
        });

        if (!match) return null;
        const meta = decodeOpsMeta(match.rib_bank_details);
        if (!meta.portalPasswordHash || !meta.portalSalt) return null;
        if (!verifyPortalPassword(plainPassword, meta.portalSalt, meta.portalPasswordHash)) return null;

        return rowToPartner(match);
    } catch {
        return null;
    }
}

/**
 * Calcule les frais de livraison/retour estimés d'un partenaire pour une ville donnée.
 */
export function getDeliveryFeeForCity(
    partner: PartnerProfile,
    targetCitySlug: string
): { deliveryMad: number; returnMad: number; totalMad: number; notes?: string } | null {
    const norm = targetCitySlug.trim().toLowerCase();
    if (!norm) return null;
    if (partner.citySlug.toLowerCase() === norm) {
        return { deliveryMad: 0, returnMad: 0, totalMad: 0, notes: "Hub d'origine (gratuit)" };
    }
    const found = partner.deliveryFees.find((f) => f.citySlug.toLowerCase() === norm);
    if (!found) return null;
    return {
        deliveryMad: found.deliveryMad,
        returnMad: found.returnMad,
        totalMad: found.deliveryMad + found.returnMad,
        notes: found.notes,
    };
}
