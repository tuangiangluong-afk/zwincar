import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { extractAdminToken, getAdminFromToken, isSuperAdmin } from "@/lib/admin-auth";
import {
    appendCopilotSessionMessages,
    checkCopilotDbHealth,
    getCopilotSessionHistory,
    listCopilotMemoryNotes,
} from "@/lib/copilot-memory";
import {
    buildCopilotSystemPrompt,
    type CopilotAnalysisResult,
    type CopilotProposedAction,
} from "@/lib/copilot-prompt";
import { executeCopilotReadTool, GEMINI_TOOL_DECLARATIONS } from "@/lib/copilot-tools";
import { buildPartnerWhatsAppUrl } from "@/lib/vendor-dispatch";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function requireAdmin(request: Request) {
    const token = extractAdminToken(request);
    if (!token) return null;
    return getAdminFromToken(token);
}

interface GeminiPart {
    text?: string;
    inlineData?: { mimeType: string; data: string };
    functionCall?: { name: string; args?: Record<string, unknown> };
    functionResponse?: { name: string; response: { result: unknown } };
}

const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGES = 4;
const MAX_IMAGE_BASE64_LEN = 5_600_000; // ~4 MB decoded per image

interface GeminiContent {
    role: "user" | "model";
    parts: GeminiPart[];
}

function extractJsonFromText(raw: string): Record<string, unknown> | null {
    const trimmed = raw.trim();
    // Strip ```json ... ``` fences if present
    const unfenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    try {
        return JSON.parse(unfenced) as Record<string, unknown>;
    } catch {
        const start = unfenced.indexOf("{");
        const end = unfenced.lastIndexOf("}");
        if (start >= 0 && end > start) {
            try {
                return JSON.parse(unfenced.slice(start, end + 1)) as Record<string, unknown>;
            } catch {
                return null;
            }
        }
        return null;
    }
}

export async function GET(request: Request) {
    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    const url = new URL(request.url);
    const contextKey = (url.searchParams.get("contextKey") || "global").trim();

    const [history, memoryNotes, dbPersisted] = await Promise.all([
        getCopilotSessionHistory(contextKey),
        listCopilotMemoryNotes(40),
        checkCopilotDbHealth(),
    ]);

    return NextResponse.json({
        contextKey,
        history,
        memoryNotes,
        dbPersisted,
        isSuperAdmin: isSuperAdmin(admin),
    });
}

export async function POST(request: Request) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:copilot:analyze:${ip}`, 25, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const admin = requireAdmin(request);
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (!apiKey) {
        return jsonError("GEMINI_API_KEY non configurée sur le serveur (ajoute-la dans .env.local et Vercel).", 500);
    }

    let body: {
        message?: string;
        contextKey?: string;
        bookingRef?: string;
        clientPhone?: string;
        clientEmail?: string;
        model?: "flash" | "pro";
        images?: Array<{ name?: string; mimeType?: string; data?: string }>;
    } = {};
    try {
        body = (await request.json()) ?? {};
    } catch {
        return jsonError("Corps JSON invalide", 400);
    }

    const rawImages = Array.isArray(body.images) ? body.images.slice(0, MAX_IMAGES) : [];
    const validImages: Array<{ name: string; mimeType: string; data: string }> = [];
    for (const img of rawImages) {
        const mimeType = String(img?.mimeType || "").trim().toLowerCase();
        const rawData = String(img?.data || "").replace(/^data:[^;]+;base64,/, "").trim();
        if (!ALLOWED_IMAGE_MIME.has(mimeType)) {
            return jsonError(`Format d'image non supporté (${mimeType || "inconnu"}). Formats acceptés : JPG, PNG, WebP.`, 400);
        }
        if (!rawData || rawData.length > MAX_IMAGE_BASE64_LEN) {
            return jsonError("Image trop lourde (max 4 Mo par image).", 400);
        }
        validImages.push({
            name: String(img?.name || "image").slice(0, 80),
            mimeType,
            data: rawData,
        });
    }

    const userText =
        (body.message || "").trim() ||
        (validImages.length > 0
            ? "Analyse cette image (billet d'avion, permis de conduire ou capture) et extrais toutes les informations utiles pour le dossier ZwinCar."
            : "");
    if (!userText) return jsonError("Message ou image requis", 400);

    const superAdmin = isSuperAdmin(admin);
    const contextKey =
        (body.contextKey || "").trim() ||
        (body.bookingRef ? `booking:${body.bookingRef.toUpperCase()}` : "") ||
        (body.clientPhone ? `phone:${body.clientPhone.replace(/\D/g, "")}` : "") ||
        "global";

    const [history, memoryNotes] = await Promise.all([
        getCopilotSessionHistory(contextKey),
        listCopilotMemoryNotes(30),
    ]);

    const memoryNotesText = memoryNotes
        .map((n) => `- [${n.scope}] ${n.content} (${n.createdAt.slice(0, 10)})`)
        .join("\n");

    const systemPrompt = buildCopilotSystemPrompt({
        nowIso: new Date().toISOString(),
        isSuperAdmin: superAdmin,
        memoryNotesText,
    });

    const contents: GeminiContent[] = [];
    // Inject last 12 messages of persistent session memory so Copilot never forgets prior turns
    for (const h of history.slice(-12)) {
        if (h.role === "user") {
            contents.push({ role: "user", parts: [{ text: h.text }] });
        } else if (h.role === "assistant") {
            contents.push({ role: "model", parts: [{ text: h.text }] });
        } else if (h.role === "action_executed") {
            contents.push({ role: "user", parts: [{ text: `[HISTORIQUE ACTION EXÉCUTÉE] ${h.text}` }] });
        }
    }

    const contextHints = [
        body.bookingRef ? `Référence active : ${body.bookingRef}` : null,
        body.clientPhone ? `Téléphone client actif : ${body.clientPhone}` : null,
        body.clientEmail ? `Email client actif : ${body.clientEmail}` : null,
    ]
        .filter(Boolean)
        .join(" | ");

    const userParts: GeminiPart[] = [
        { text: contextHints ? `${contextHints}\n\n${userText}` : userText },
        ...validImages.map((img) => ({
            inlineData: { mimeType: img.mimeType, data: img.data },
        })),
    ];

    contents.push({
        role: "user",
        parts: userParts,
    });

    const modelName = body.model === "pro" ? "gemini-2.5-pro" : "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;

    const toolsUsed: string[] = [];
    let finalText = "";

    // Function calling loop (max 6 rounds)
    for (let step = 0; step < 6; step++) {
        const res = await fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey,
            },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents,
                tools: [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }],
                generationConfig: {
                    temperature: 0.2,
                    maxOutputTokens: 3000,
                },
            }),
        });

        const data = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
            error?: { message?: string };
        };

        if (!res.ok) {
            return jsonError(`Erreur Gemini (${res.status}) : service IA temporairement indisponible.`, 502);
        }

        const parts = data.candidates?.[0]?.content?.parts || [];
        const fnCalls = parts.filter((p) => p.functionCall);

        if (fnCalls.length === 0) {
            finalText = parts.map((p) => p.text || "").join("\n").trim();
            break;
        }

        // Append model function calls
        contents.push({ role: "model", parts });

        // Execute all read-only tool calls in parallel
        const fnResponses: GeminiPart[] = await Promise.all(
            fnCalls.map(async (p) => {
                const fn = p.functionCall!;
                toolsUsed.push(fn.name);
                const result = await executeCopilotReadTool(fn.name, fn.args || {}, {
                    isSuperAdmin: superAdmin,
                });
                return {
                    functionResponse: {
                        name: fn.name,
                        response: { result },
                    },
                };
            })
        );

        contents.push({ role: "user", parts: fnResponses });
    }

    const parsed = extractJsonFromText(finalText);
    const rawActions = Array.isArray(parsed?.proposedActions)
        ? (parsed.proposedActions as CopilotProposedAction[])
        : [];

    // Enforce RBAC + server-generated UUIDs (never trust LLM "act_1" for idempotency) + wa.me fallback URLs
    const safeActions: CopilotProposedAction[] = rawActions
        .filter((a) => a && typeof a.type === "string" && typeof a.body === "string")
        .filter((a) => superAdmin || (a.type !== "stripe_link" && a.type !== "save_memory_note" && !a.requiresSuperAdmin))
        .map((a) => ({
            ...a,
            id: `act_${crypto.randomUUID()}`,
            newBooking:
                a.newBooking && !superAdmin
                    ? { ...a.newBooking, partnerNetMad: undefined, sendStripeLink: false }
                    : a.newBooking,
            bookingPatch:
                a.bookingPatch && !superAdmin
                    ? { ...a.bookingPatch, partnerNetMad: undefined }
                    : a.bookingPatch,
            waFallbackUrl:
                (a.type === "whatsapp_partner" || a.type === "whatsapp_client") && a.recipientPhone
                    ? buildPartnerWhatsAppUrl(a.recipientPhone, a.body)
                    : undefined,
        }));

    const rawPricing = parsed?.pricing as CopilotAnalysisResult["pricing"] | undefined;
    const safePricing = rawPricing
        ? {
              days: rawPricing.days,
              standardEur: rawPricing.standardEur,
              serenityEur: rawPricing.serenityEur,
              depositEur: rawPricing.depositEur,
              partnerNetMad: superAdmin ? (rawPricing.partnerNetMad ?? null) : null,
              marginEur: superAdmin ? (rawPricing.marginEur ?? null) : null,
          }
        : null;

    const analysis: CopilotAnalysisResult = {
        summary:
            typeof parsed?.summary === "string" && parsed.summary.trim()
                ? parsed.summary.trim()
                : finalText || "Analyse terminée.",
        warnings: Array.isArray(parsed?.warnings)
            ? parsed.warnings.filter((w): w is string => typeof w === "string")
            : [],
        pricing: safePricing,
        proposedActions: safeActions,
        toolsUsed: Array.from(new Set(toolsUsed)),
    };

    // Persist conversation turn in Supabase copilot_sessions (never store raw base64 images in text history)
    const persistedUserText =
        validImages.length > 0
            ? `${userText}\n[Images jointes : ${validImages.map((i) => i.name).join(", ")}]`
            : userText;
    const now = new Date().toISOString();
    const updatedHistory = await appendCopilotSessionMessages(
        contextKey,
        [
            {
                id: `msg_${crypto.randomBytes(6).toString("hex")}`,
                role: "user",
                text: persistedUserText,
                actor: admin.email,
                createdAt: now,
            },
            {
                id: `msg_${crypto.randomBytes(6).toString("hex")}`,
                role: "assistant",
                text: analysis.summary,
                actor: modelName,
                createdAt: new Date().toISOString(),
                meta: {
                    warnings: analysis.warnings,
                    pricing: analysis.pricing,
                    toolsUsed: analysis.toolsUsed,
                    proposedCount: analysis.proposedActions.length,
                },
            },
        ],
        admin.email
    );

    const dbPersisted = await checkCopilotDbHealth();

    return NextResponse.json({
        contextKey,
        model: modelName,
        analysis,
        history: updatedHistory,
        dbPersisted,
        isSuperAdmin: superAdmin,
    });
}
