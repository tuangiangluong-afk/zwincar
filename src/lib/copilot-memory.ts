/**
 * Mémoire persistante du ZwinCar AI Ops Copilot (Supabase + fallback mémoire).
 *
 * Stocke :
 *  1. Historique complet des échanges Copilot par contexte (`booking:ZW-...`, `phone:...`, `global`)
 *  2. Notes de mémoire métier long-terme (ex: "Hicham complet 14-21 janv", "Imad 400 DH/j pistes OK")
 *  3. Registre d'exécutions avec clé d'idempotency (anti double-envoi + audit complet)
 */

import crypto from "node:crypto";

export interface CopilotHistoryMessage {
    id: string;
    role: "user" | "assistant" | "action_executed";
    text: string;
    actor?: string;
    createdAt: string;
    meta?: Record<string, unknown>;
}

export interface CopilotMemoryNote {
    id: string;
    scope: string;
    content: string;
    createdBy: string;
    createdAt: string;
}

export interface CopilotExecutionRecord {
    idempotencyKey: string;
    contextKey: string;
    actionType: string;
    executedBy: string;
    status: "ok" | "error";
    result: Record<string, unknown>;
    executedAt: string;
}

const g = globalThis as unknown as {
    __copilotSessions?: Map<string, CopilotHistoryMessage[]>;
    __copilotNotes?: CopilotMemoryNote[];
    __copilotExecs?: Map<string, CopilotExecutionRecord>;
};
if (!g.__copilotSessions) g.__copilotSessions = new Map();
if (!g.__copilotNotes) g.__copilotNotes = [];
if (!g.__copilotExecs) g.__copilotExecs = new Map();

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

export async function checkCopilotDbHealth(): Promise<boolean> {
    const cfg = getSupabaseRestConfig();
    if (!cfg) return false;
    try {
        const res = await fetch(`${cfg.url}/rest/v1/copilot_sessions?select=context_key&limit=1`, {
            headers: cfg.headers,
            cache: "no-store",
        });
        return res.ok;
    } catch {
        return false;
    }
}

export async function getCopilotSessionHistory(contextKey: string): Promise<CopilotHistoryMessage[]> {
    const cfg = getSupabaseRestConfig();
    if (cfg) {
        try {
            const res = await fetch(
                `${cfg.url}/rest/v1/copilot_sessions?context_key=eq.${encodeURIComponent(contextKey)}&select=messages&limit=1`,
                { headers: cfg.headers, cache: "no-store" }
            );
            if (res.ok) {
                const rows = (await res.json()) as Array<{ messages?: CopilotHistoryMessage[] }>;
                if (rows[0] && Array.isArray(rows[0].messages)) {
                    g.__copilotSessions!.set(contextKey, rows[0].messages);
                    return rows[0].messages;
                }
            }
        } catch {
            // Fallback mémoire si la table n'est pas encore créée
        }
    }
    return g.__copilotSessions!.get(contextKey) || [];
}

export async function appendCopilotSessionMessages(
    contextKey: string,
    newMessages: CopilotHistoryMessage[],
    updatedBy: string
): Promise<CopilotHistoryMessage[]> {
    const existing = await getCopilotSessionHistory(contextKey);
    const merged = [...existing, ...newMessages].slice(-60); // garde les 60 derniers échanges par contexte
    g.__copilotSessions!.set(contextKey, merged);

    const cfg = getSupabaseRestConfig();
    if (cfg) {
        try {
            await fetch(`${cfg.url}/rest/v1/copilot_sessions`, {
                method: "POST",
                headers: { ...cfg.headers, Prefer: "resolution=merge-duplicates,return=minimal" },
                body: JSON.stringify({
                    context_key: contextKey,
                    messages: merged,
                    updated_by: updatedBy,
                    updated_at: new Date().toISOString(),
                }),
            });
        } catch {
            // non-bloquant
        }
    }
    return merged;
}

export async function listCopilotMemoryNotes(limit = 50): Promise<CopilotMemoryNote[]> {
    const cfg = getSupabaseRestConfig();
    if (cfg) {
        try {
            const res = await fetch(
                `${cfg.url}/rest/v1/copilot_memory_notes?select=*&order=created_at.desc&limit=${limit}`,
                { headers: cfg.headers, cache: "no-store" }
            );
            if (res.ok) {
                const rows = (await res.json()) as Array<{
                    id: string;
                    scope: string;
                    content: string;
                    created_by: string;
                    created_at: string;
                }>;
                const mapped = rows.map((r) => ({
                    id: r.id,
                    scope: r.scope,
                    content: r.content,
                    createdBy: r.created_by,
                    createdAt: r.created_at,
                }));
                g.__copilotNotes = mapped;
                return mapped;
            }
        } catch {
            // fallback mémoire
        }
    }
    return g.__copilotNotes!.slice(0, limit);
}

export async function addCopilotMemoryNote(input: {
    scope: string;
    content: string;
    createdBy: string;
}): Promise<CopilotMemoryNote> {
    const now = new Date().toISOString();
    const fallbackNote: CopilotMemoryNote = {
        id: crypto.randomUUID(),
        scope: input.scope.trim() || "global",
        content: input.content.trim(),
        createdBy: input.createdBy,
        createdAt: now,
    };

    const cfg = getSupabaseRestConfig();
    if (cfg) {
        try {
            const res = await fetch(`${cfg.url}/rest/v1/copilot_memory_notes`, {
                method: "POST",
                headers: { ...cfg.headers, Prefer: "return=representation" },
                body: JSON.stringify({
                    scope: fallbackNote.scope,
                    content: fallbackNote.content,
                    created_by: fallbackNote.createdBy,
                }),
            });
            if (res.ok) {
                const rows = (await res.json()) as Array<{
                    id: string;
                    scope: string;
                    content: string;
                    created_by: string;
                    created_at: string;
                }>;
                if (rows[0]) {
                    const saved: CopilotMemoryNote = {
                        id: rows[0].id,
                        scope: rows[0].scope,
                        content: rows[0].content,
                        createdBy: rows[0].created_by,
                        createdAt: rows[0].created_at,
                    };
                    g.__copilotNotes = [saved, ...(g.__copilotNotes || []).filter((n) => n.id !== saved.id)];
                    return saved;
                }
            }
        } catch {
            // fallback mémoire
        }
    }

    g.__copilotNotes = [fallbackNote, ...(g.__copilotNotes || [])];
    return fallbackNote;
}

export async function deleteCopilotMemoryNote(id: string): Promise<void> {
    g.__copilotNotes = (g.__copilotNotes || []).filter((n) => n.id !== id);
    const cfg = getSupabaseRestConfig();
    if (cfg) {
        try {
            await fetch(`${cfg.url}/rest/v1/copilot_memory_notes?id=eq.${encodeURIComponent(id)}`, {
                method: "DELETE",
                headers: cfg.headers,
            });
        } catch {
            // ignore
        }
    }
}

export async function getCopilotExecution(idempotencyKey: string): Promise<CopilotExecutionRecord | null> {
    const inMem = g.__copilotExecs!.get(idempotencyKey);
    if (inMem) return inMem;

    const cfg = getSupabaseRestConfig();
    if (cfg) {
        try {
            const res = await fetch(
                `${cfg.url}/rest/v1/copilot_executions?idempotency_key=eq.${encodeURIComponent(idempotencyKey)}&select=*&limit=1`,
                { headers: cfg.headers, cache: "no-store" }
            );
            if (res.ok) {
                const rows = (await res.json()) as Array<{
                    idempotency_key: string;
                    context_key: string;
                    action_type: string;
                    executed_by: string;
                    status: "ok" | "error";
                    result: Record<string, unknown>;
                    executed_at: string;
                }>;
                const r = rows[0];
                if (r) {
                    const rec: CopilotExecutionRecord = {
                        idempotencyKey: r.idempotency_key,
                        contextKey: r.context_key,
                        actionType: r.action_type,
                        executedBy: r.executed_by,
                        status: r.status,
                        result: r.result || {},
                        executedAt: r.executed_at,
                    };
                    g.__copilotExecs!.set(idempotencyKey, rec);
                    return rec;
                }
            }
        } catch {
            // ignore
        }
    }
    return null;
}

export async function recordCopilotExecution(rec: CopilotExecutionRecord): Promise<void> {
    g.__copilotExecs!.set(rec.idempotencyKey, rec);
    const cfg = getSupabaseRestConfig();
    if (cfg) {
        try {
            await fetch(`${cfg.url}/rest/v1/copilot_executions`, {
                method: "POST",
                headers: { ...cfg.headers, Prefer: "resolution=merge-duplicates,return=minimal" },
                body: JSON.stringify({
                    idempotency_key: rec.idempotencyKey,
                    context_key: rec.contextKey,
                    action_type: rec.actionType,
                    executed_by: rec.executedBy,
                    status: rec.status,
                    result: rec.result,
                    executed_at: rec.executedAt,
                }),
            });
        } catch {
            // non-bloquant
        }
    }
}
