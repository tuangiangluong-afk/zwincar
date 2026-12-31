/**
 * Persistance des messages du formulaire de contact site (`public.contact_messages`)
 * pour qu'ils apparaissent dans la Boîte Demandes Unifiée (`/admin/inbox`).
 */

export interface ContactMessageRecord {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    city?: string | null;
    subject?: string | null;
    message: string;
    status: "new" | "replied" | "converted" | "archived";
    createdAt: string;
}

function getSupabaseRestConfig(): { url: string; headers: Record<string, string> } | null {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return null;
    return {
        url,
        headers: {
            "Content-Type": "application/json",
            ...(key.startsWith("sb_secret_")
                ? { apikey: key }
                : { apikey: key, Authorization: `Bearer ${key}` }),
        },
    };
}

export async function saveContactMessage(input: {
    name: string;
    email: string;
    phone?: string;
    city?: string;
    subject?: string;
    message: string;
}): Promise<ContactMessageRecord | null> {
    const cfg = getSupabaseRestConfig();
    if (!cfg) return null;
    try {
        const res = await fetch(`${cfg.url}/rest/v1/contact_messages`, {
            method: "POST",
            headers: { ...cfg.headers, Prefer: "return=representation" },
            body: JSON.stringify({
                name: input.name.trim(),
                email: input.email.trim(),
                phone: input.phone?.trim() || null,
                city: input.city?.trim() || null,
                subject: input.subject?.trim() || null,
                message: input.message.trim(),
                status: "new",
            }),
        });
        if (!res.ok) return null;
        const rows = (await res.json()) as Array<{
            id: string;
            name: string;
            email: string;
            phone?: string | null;
            city?: string | null;
            subject?: string | null;
            message: string;
            status: "new" | "replied" | "converted" | "archived";
            created_at: string;
        }>;
        const r = rows[0];
        if (!r) return null;
        return {
            id: r.id,
            name: r.name,
            email: r.email,
            phone: r.phone,
            city: r.city,
            subject: r.subject,
            message: r.message,
            status: r.status,
            createdAt: r.created_at,
        };
    } catch {
        return null;
    }
}

export async function listContactMessages(limit = 100): Promise<ContactMessageRecord[]> {
    const cfg = getSupabaseRestConfig();
    if (!cfg) return [];
    try {
        const res = await fetch(
            `${cfg.url}/rest/v1/contact_messages?select=*&order=created_at.desc&limit=${limit}`,
            { headers: cfg.headers, cache: "no-store" }
        );
        if (!res.ok) return [];
        const rows = (await res.json()) as Array<{
            id: string;
            name: string;
            email: string;
            phone?: string | null;
            city?: string | null;
            subject?: string | null;
            message: string;
            status: "new" | "replied" | "converted" | "archived";
            created_at: string;
        }>;
        return rows.map((r) => ({
            id: r.id,
            name: r.name,
            email: r.email,
            phone: r.phone,
            city: r.city,
            subject: r.subject,
            message: r.message,
            status: r.status,
            createdAt: r.created_at,
        }));
    } catch {
        return [];
    }
}
