import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { extractAdminToken, getAdminFromToken, isSuperAdmin } from "@/lib/admin-auth";
import {
    addCopilotMemoryNote,
    appendCopilotSessionMessages,
    getCopilotExecution,
    recordCopilotExecution,
} from "@/lib/copilot-memory";
import type { CopilotActionType } from "@/lib/copilot-prompt";
import { getBookingStore } from "@/lib/booking-store";
import { sendWhatsAppDirectText } from "@/lib/whatsapp";
import { recordWhatsAppMessagePersistent } from "@/lib/whatsapp-chat-store";
import { buildPartnerWhatsAppUrl } from "@/lib/vendor-dispatch";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`admin:copilot:exec:${ip}`, 30, 60 * 1000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const token = extractAdminToken(request);
    const admin = token ? getAdminFromToken(token) : null;
    if (!admin) return jsonError("Session administrateur invalide ou expirée", 401);

    let body: {
        idempotencyKey?: string;
        contextKey?: string;
        type?: CopilotActionType;
        recipientName?: string;
        recipientPhone?: string;
        recipientEmail?: string;
        subject?: string;
        body?: string;
        bookingRef?: string;
        stripeAmountEur?: number;
        memoryScope?: string;
    } = {};
    try {
        body = (await request.json()) ?? {};
    } catch {
        return jsonError("Corps JSON invalide", 400);
    }

    const actionType = body.type;
    if (!actionType) return jsonError("Type d'action requis", 400);

    // RBAC strict : Stripe réservé Super Admin
    if (actionType === "stripe_link" && !isSuperAdmin(admin)) {
        return jsonError("Génération de lien Stripe réservée au Super Admin", 403);
    }

    const contextKey = (body.contextKey || "global").trim();
    const idempotencyKey = (body.idempotencyKey || "").trim();

    // Anti double-envoi
    if (idempotencyKey) {
        const existing = await getCopilotExecution(idempotencyKey);
        if (existing) {
            return NextResponse.json({
                duplicate: true,
                alreadyExecutedAt: existing.executedAt,
                result: existing.result,
            });
        }
    }

    const now = new Date().toISOString();
    let result: Record<string, unknown> = {};
    let auditSummary = "";

    try {
        if (actionType === "whatsapp_client" || actionType === "whatsapp_partner") {
            const phone = (body.recipientPhone || "").trim();
            const text = (body.body || "").trim();
            if (!phone || !text) return jsonError("Téléphone et message requis", 400);

            const wa = await sendWhatsAppDirectText({ toPhone: phone, message: text });
            const delivered = Boolean(wa.success && !wa.simulated);
            if (delivered) {
                await recordWhatsAppMessagePersistent({
                    phone,
                    sender: "admin",
                    text,
                    messageId: wa.messageId,
                    status: "delivered",
                });
            }
            const waFallbackUrl = buildPartnerWhatsAppUrl(phone, text);
            result = {
                delivered,
                messageId: wa.messageId,
                error: wa.error,
                waFallbackUrl,
            };
            auditSummary = `WhatsApp (${actionType}) vers ${body.recipientName || phone} : ${delivered ? "Envoyé API Meta" : "Fallback wa.me requis"}`;
        } else if (actionType === "email_client") {
            const to = (body.recipientEmail || "").replace(/[\r\n]/g, "").trim();
            const subject = (body.subject || "ZwinCar — Réponse à votre demande").replace(/[\r\n]/g, " ").trim();
            const text = (body.body || "").trim();
            if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !text) {
                return jsonError("Email destinataire valide et texte requis", 400);
            }

            const apiKey = process.env.RESEND_API_KEY;
            if (!apiKey) return jsonError("RESEND_API_KEY non configurée", 500);

            const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:14px;line-height:1.6;color:#1e293b;">${text
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/\n/g, "<br/>")}</div>`;

            const r = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${apiKey}`,
                },
                body: JSON.stringify({
                    from: "ZwinCar <hello@zwincar.com>",
                    to: [to],
                    bcc: ["hello@zwincar.com"],
                    reply_to: "hello@zwincar.com",
                    subject,
                    text,
                    html,
                }),
            });
            const d = (await r.json()) as { id?: string; message?: string };
            if (!r.ok) return jsonError(d.message || "Erreur Resend", 502);
            result = { sent: true, resendId: d.id, to, subject };
            auditSummary = `Email envoyé à ${to} (${subject})`;
        } else if (actionType === "save_memory_note") {
            const content = (body.body || "").trim();
            if (!content) return jsonError("Contenu de note requis", 400);
            const note = await addCopilotMemoryNote({
                scope: body.memoryScope || contextKey,
                content,
                createdBy: admin.email,
            });
            result = { saved: true, note };
            auditSummary = `Mémoire enregistrée [${note.scope}] : ${note.content}`;
        } else if (actionType === "stripe_link") {
            const stripeKey = process.env.STRIPE_SECRET_KEY;
            if (!stripeKey) return jsonError("STRIPE_SECRET_KEY non configurée", 500);
            const rawAmount = Math.round(Number(body.stripeAmountEur) || 0);
            if (rawAmount < 5 || rawAmount > 5000) {
                return jsonError("Montant Stripe invalide (entre 5 € et 5 000 €)", 400);
            }
            const amountEur = rawAmount;
            const rawRef = (body.bookingRef || `ZW-CP${Date.now().toString().slice(-4)}`).trim().toUpperCase();
            if (!/^ZW-[A-Z0-9-]+$/.test(rawRef)) {
                return jsonError("Format de référence dossier invalide (attendu ZW-...)", 400);
            }
            const ref = rawRef;

            const params = new URLSearchParams({
                mode: "payment",
                "line_items[0][price_data][currency]": "eur",
                "line_items[0][price_data][unit_amount]": String(amountEur * 100),
                "line_items[0][price_data][product_data][name]": `Acompte ZwinCar — ${ref}`,
                "line_items[0][price_data][product_data][description]": (body.body || "Acompte réservation ZwinCar").slice(0, 200),
                "line_items[0][quantity]": "1",
                success_url: `https://zwincar.com/booking/${ref}?paid=1`,
                cancel_url: `https://zwincar.com/booking/${ref}`,
                "metadata[booking_ref]": ref,
            });
            if (body.recipientEmail?.includes("@")) {
                params.set("customer_email", body.recipientEmail.trim());
            }

            const sRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${stripeKey}`,
                    "Content-Type": "application/x-www-form-urlencoded",
                },
                body: params.toString(),
            });
            const sData = (await sRes.json()) as { id?: string; url?: string; error?: { message?: string } };
            if (!sRes.ok || !sData.url) {
                return jsonError(sData.error?.message || "Erreur Stripe", 502);
            }
            result = { url: sData.url, sessionId: sData.id, amountEur, ref };
            auditSummary = `Lien Stripe LIVE ${amountEur} € créé (${ref})`;

            // Si un dossier existe, enregistre le stripeSessionId
            if (body.bookingRef) {
                const store = getBookingStore();
                const current = await store.get(ref);
                if (current) {
                    const next = structuredClone(current);
                    next.stripeSessionId = sData.id;
                    next.updatedAt = now;
                    next.events = [
                        ...(next.events || []),
                        { at: now, type: "copilot_stripe_link", actor: "admin", note: auditSummary },
                    ];
                    await store.save(next, current.version).catch(() => {});
                }
            }
        } else {
            return jsonError(`Action non supportée: ${actionType}`, 400);
        }

        if (idempotencyKey) {
            await recordCopilotExecution({
                idempotencyKey,
                contextKey,
                actionType,
                executedBy: admin.email,
                status: "ok",
                result,
                executedAt: now,
            });
        }

        await appendCopilotSessionMessages(
            contextKey,
            [
                {
                    id: `exec_${crypto.randomBytes(6).toString("hex")}`,
                    role: "action_executed",
                    text: `${auditSummary} (validé par ${admin.email})`,
                    actor: admin.email,
                    createdAt: now,
                    meta: result,
                },
            ],
            admin.email
        );

        return NextResponse.json({ success: true, result, auditSummary });
    } catch (err) {
        return jsonError(err instanceof Error ? err.message : "Erreur exécution action", 500);
    }
}
