import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { extractAdminToken, getAdminFromToken, isSuperAdmin } from "@/lib/admin-auth";
import {
    addCopilotMemoryNote,
    appendCopilotSessionMessages,
    getCopilotExecution,
    recordCopilotExecution,
} from "@/lib/copilot-memory";
import type { CopilotActionType, CopilotNewBookingPayload } from "@/lib/copilot-prompt";
import { getBookingStore } from "@/lib/booking-store";
import {
    generateBookingRef,
    MAD_PER_EUR,
    rentalDays,
    type BookingRecord,
    type BookingStatus,
    type Transmission,
} from "@/lib/booking-engine";
import { MOROCCAN_HUBS } from "@/lib/morocco-data";
import { getPartnerById } from "@/lib/partner-store";
import type { Locale } from "@/lib/i18n";
import { sendWhatsAppDirectText } from "@/lib/whatsapp";
import { recordWhatsAppMessagePersistent } from "@/lib/whatsapp-chat-store";
import { buildPartnerWhatsAppUrl } from "@/lib/vendor-dispatch";
import { jsonError, getClientIp, tooManyRequests } from "@/lib/api-helpers";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set<BookingStatus>([
    "awaiting_payment",
    "confirmed",
    "checked_in",
    "checked_out",
    "completed",
    "cancelled",
    "no_show",
    "expired",
]);

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function buildBrandedZwinCarHtml(bodyText: string, cta?: { label: string; url: string }): string {
    const paragraphs = escapeHtml(bodyText).replace(/\n/g, "<br/>");
    const ctaHtml = cta
        ? `<p style="margin:24px 0;"><a href="${escapeHtml(cta.url)}" style="background:#C9572C;color:#ffffff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700;display:inline-block;">${escapeHtml(cta.label)} →</a></p>`
        : "";
    return `<div style="max-width:600px;margin:0 auto;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1e293b;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
  <div style="background:#0f172a;padding:16px 24px;color:#ffffff;">
    <span style="font-size:18px;font-weight:800;letter-spacing:-0.02em;">ZwinCar<span style="color:#C9572C;">.</span></span>
    <span style="font-size:11px;color:#94a3b8;margin-left:10px;">Location de voitures au Maroc</span>
  </div>
  <div style="padding:24px;font-size:14px;line-height:1.65;">
    <div>${paragraphs}</div>
    ${ctaHtml}
  </div>
  <div style="background:#f8fafc;padding:14px 24px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
    ZwinCar.com · WhatsApp Support 24/7 : +212 7 20 79 40 46 · <a href="https://zwincar.com" style="color:#C9572C;text-decoration:none;">zwincar.com</a>
  </div>
</div>`;
}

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
        newBooking?: CopilotNewBookingPayload;
        bookingPatch?: {
            status?: string;
            flightNumber?: string;
            pickupDate?: string;
            pickupTime?: string;
            returnDate?: string;
            returnTime?: string;
            partnerId?: string;
            partnerBalanceMad?: number;
            partnerNetMad?: number;
            pisteAllowed?: boolean;
            notes?: string;
        };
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

    const superAdmin = isSuperAdmin(admin);

    // RBAC strict : Stripe & Mémoire globale réservés Super Admin
    if (actionType === "stripe_link" && !superAdmin) {
        return jsonError("Génération de lien Stripe réservée au Super Admin", 403);
    }
    if (actionType === "save_memory_note" && !superAdmin) {
        return jsonError("Enregistrement en mémoire Ops réservé au Super Admin", 403);
    }

    const contextKey = (body.contextKey || "global").trim();
    const idempotencyKey = (body.idempotencyKey || "").trim();

    // Anti double-envoi (uniquement pour les actions déjà réussies)
    if (idempotencyKey) {
        const existing = await getCopilotExecution(idempotencyKey);
        if (existing && existing.status === "ok") {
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
    let markCompleted = true;

    try {
        if (actionType === "whatsapp_client" || actionType === "whatsapp_partner") {
            const phone = (body.recipientPhone || "").trim();
            const text = (body.body || "").trim();
            if (!phone || !text) return jsonError("Téléphone et message requis", 400);

            const wa = await sendWhatsAppDirectText({ toPhone: phone, message: text });
            const delivered = Boolean(wa.success && !wa.simulated);
            const waFallbackUrl = buildPartnerWhatsAppUrl(phone, text);

            if (delivered) {
                await recordWhatsAppMessagePersistent({
                    phone,
                    sender: "admin",
                    text,
                    messageId: wa.messageId,
                    status: "delivered",
                });
                result = { delivered: true, messageId: wa.messageId, waFallbackUrl };
                auditSummary = `WhatsApp (${actionType}) envoyé à ${body.recipientName || phone} (Meta API OK)`;
            } else {
                // NE PAS verrouiller l'idempotency en "ok" si Meta a refusé (fenêtre 24h)
                markCompleted = false;
                return NextResponse.json({
                    success: false,
                    delivered: false,
                    error: wa.error || "Fenêtre Meta 24h fermée — utilise le bouton wa.me",
                    result: { delivered: false, waFallbackUrl, error: wa.error },
                });
            }
        } else if (actionType === "email_client") {
            const to = (body.recipientEmail || "").replace(/[\r\n]/g, "").trim();
            const subject = (body.subject || "ZwinCar — Réponse à votre demande").replace(/[\r\n]/g, " ").trim();
            const text = (body.body || "").trim();
            if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !text) {
                return jsonError("Email destinataire valide et texte requis", 400);
            }

            const apiKey = process.env.RESEND_API_KEY;
            if (!apiKey) return jsonError("RESEND_API_KEY non configurée", 500);

            const html = buildBrandedZwinCarHtml(text);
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
        } else if (actionType === "create_booking") {
            const nb = body.newBooking;
            if (!nb) return jsonError("Données newBooking requises", 400);

            const clientName = String(nb.clientName || body.recipientName || "").trim();
            const rawEmail = String(nb.clientEmail || body.recipientEmail || "").trim().toLowerCase();
            const clientPhone = String(nb.clientPhone || body.recipientPhone || "").trim();
            const vehicleName = String(nb.vehicleName || "").trim();
            const pickupHub = String(nb.pickupHub || "marrakech").trim().toLowerCase();
            const returnHub = String(nb.returnHub || pickupHub).trim().toLowerCase();
            const pickupDate = String(nb.pickupDate || "").trim();
            const pickupTime = String(nb.pickupTime || "10:00").trim();
            const returnDate = String(nb.returnDate || "").trim();
            const returnTime = String(nb.returnTime || "10:00").trim();

            if (!clientName || !vehicleName || !pickupDate || !returnDate) {
                return jsonError("Champs requis pour créer la résa : nom client, véhicule, dates départ/retour.", 400);
            }

            let days = 1;
            try {
                days = rentalDays(pickupDate, pickupTime, returnDate, returnTime);
            } catch (err) {
                return jsonError(err instanceof Error ? err.message : "Dates invalides", 400);
            }

            const totalEur = Math.max(10, Math.round(Number(nb.totalEur || 0)));
            const acompteEur = Math.max(5, Math.round(Number(body.stripeAmountEur || Math.round(totalEur * 0.2))));
            const balanceEur = Math.max(0, totalEur - acompteEur);
            const balanceMad = balanceEur * MAD_PER_EUR;
            const serenityPack = Boolean(nb.serenityPack);
            const depositEur = serenityPack ? 0 : Math.max(0, Math.round(Number(nb.depositEur ?? 300)));
            const depositMad = depositEur * MAD_PER_EUR;
            const transmission: Transmission = nb.transmission === "Automatique" ? "Automatique" : "Manuelle";
            const locale: Locale = ["fr", "en", "es", "nl"].includes(String(nb.locale))
                ? (String(nb.locale) as Locale)
                : "fr";

            const pHub = MOROCCAN_HUBS.find((h) => h.slug === pickupHub);
            const rHub = MOROCCAN_HUBS.find((h) => h.slug === returnHub);
            const hubName =
                pHub && rHub && pHub.slug !== rHub.slug
                    ? `${pHub.name} → ${rHub.name}`
                    : pHub?.name || pickupHub;

            const partner = nb.partnerId ? await getPartnerById(nb.partnerId) : null;
            const phoneDigits = clientPhone.replace(/\D/g, "");
            const effectiveEmail =
                rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
                    ? rawEmail
                    : `whatsapp-${phoneDigits || crypto.randomBytes(4).toString("hex")}@zwincar.local`;
            const hasRealEmail = !effectiveEmail.endsWith("@zwincar.local");

            const ref = generateBookingRef();
            const upsells: string[] = [];
            if (serenityPack) upsells.push("franchise-zero");
            if (nb.secondDriver) upsells.push("second-driver");

            const record: BookingRecord = {
                ref,
                version: 1,
                status: "awaiting_payment",
                locale,
                createdAt: now,
                updatedAt: now,
                accessToken: crypto.randomBytes(16).toString("hex"),
                client: {
                    fullName: clientName,
                    email: effectiveEmail,
                    phone: clientPhone,
                    flightNumber: nb.flightNumber?.trim() || undefined,
                    notes: nb.notes?.trim() || undefined,
                },
                rental: {
                    vehicleId: "copilot-vehicle",
                    vehicleName,
                    transmission,
                    pickupHub,
                    hubName,
                    returnHub,
                    airportCode: pHub?.airportCode,
                    meetingPointDetail: nb.meetingPointDetail?.trim() || pHub?.meetingPointDetail || undefined,
                    pickupDate,
                    pickupTime,
                    returnDate,
                    returnTime,
                    days,
                },
                quote: {
                    currency: "EUR",
                    days,
                    dailyRateEur: Math.round(totalEur / days),
                    dailyRateMad: Math.round((totalEur / days) * MAD_PER_EUR),
                    seasonLabel: "Tarif Copilot Ops",
                    seasonMultiplier: 1,
                    discountRate: 0,
                    lines: [
                        {
                            id: "base",
                            kind: "base",
                            label: `${vehicleName} (${days} j)`,
                            amountEur: totalEur,
                            amountMad: totalEur * MAD_PER_EUR,
                        },
                    ],
                    baseEur: totalEur,
                    baseMad: totalEur * MAD_PER_EUR,
                    extrasEur: 0,
                    extrasMad: 0,
                    totalEur,
                    totalMad: totalEur * MAD_PER_EUR,
                    acompteEur,
                    acompteMad: acompteEur * MAD_PER_EUR,
                    balanceEur,
                    balanceMad,
                    depositEur,
                    depositMad,
                    hasZeroDeposit: serenityPack,
                    youngDriver: false,
                    crossHub: pickupHub !== returnHub,
                    upsells,
                },
                paidEur: 0,
                assignedVendor: partner
                    ? {
                          id: partner.id,
                          name: partner.name,
                          phone: partner.whatsappPhone,
                          email: partner.email || undefined,
                          lang: partner.preferredLang,
                          balanceMad,
                          netCostMad: superAdmin ? nb.partnerNetMad : undefined,
                          pisteAllowed: nb.pisteAllowed ?? partner.pisteAllowed,
                          assignedAt: now,
                      }
                    : undefined,
                attribution: { source: "copilot-ops" },
                lifecycleSent: [],
                events: [
                    {
                        at: now,
                        type: "copilot_booking_created",
                        actor: "admin",
                        note: `Dossier créé via Copilot IA par ${admin.email} (${totalEur} € total · acompte ${acompteEur} €).`,
                    },
                ],
            };

            const store = getBookingStore();
            const saved = await store.create(record);

            let stripeUrl: string | undefined;
            let emailSent = false;
            let whatsappSent = false;
            let waFallbackUrl: string | undefined;

            // Optionnel (Super Admin uniquement) : générer & envoyer le lien Stripe 20 % dans la foulée
            if (superAdmin && nb.sendStripeLink && process.env.STRIPE_SECRET_KEY) {
                const params = new URLSearchParams({
                    mode: "payment",
                    "line_items[0][price_data][currency]": "eur",
                    "line_items[0][price_data][unit_amount]": String(acompteEur * 100),
                    "line_items[0][price_data][product_data][name]": `Acompte ZwinCar — ${saved.ref} · ${saved.rental.vehicleName}`,
                    "line_items[0][price_data][product_data][description]": `${saved.rental.hubName} (${saved.rental.pickupDate} → ${saved.rental.returnDate})`,
                    "line_items[0][quantity]": "1",
                    success_url: `https://zwincar.com/booking/${saved.ref}?paid=1&token=${saved.accessToken}`,
                    cancel_url: `https://zwincar.com/booking/${saved.ref}?token=${saved.accessToken}`,
                    "metadata[booking_ref]": saved.ref,
                });
                if (hasRealEmail) params.set("customer_email", effectiveEmail);

                const sRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
                        "Content-Type": "application/x-www-form-urlencoded",
                    },
                    body: params.toString(),
                });
                const sData = (await sRes.json()) as { id?: string; url?: string };
                if (sRes.ok && sData.url) {
                    stripeUrl = sData.url;
                    const withStripe = structuredClone(saved);
                    withStripe.stripeSessionId = sData.id;
                    withStripe.updatedAt = new Date().toISOString();
                    withStripe.events = [
                        ...(withStripe.events || []),
                        { at: withStripe.updatedAt, type: "copilot_stripe_link", actor: "admin", note: `Lien Stripe LIVE ${acompteEur} € créé à la création` },
                    ];
                    await store.save(withStripe, saved.version).catch(() => {});

                    const msgBody =
                        (body.body || "").trim() ||
                        `Bonjour ${clientName},\n\nVoici le récapitulatif de votre dossier ${saved.ref} (${vehicleName}, ${pickupDate} → ${returnDate}, total ${totalEur} €) ainsi que votre lien sécurisé Stripe d'acompte (${acompteEur} €).`;

                    if (hasRealEmail && process.env.RESEND_API_KEY) {
                        const html = buildBrandedZwinCarHtml(msgBody, {
                            label: `Régler l'acompte de ${acompteEur} € (Stripe sécurisé)`,
                            url: sData.url,
                        });
                        const eRes = await fetch("https://api.resend.com/emails", {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json",
                                Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                            },
                            body: JSON.stringify({
                                from: "ZwinCar <hello@zwincar.com>",
                                to: [effectiveEmail],
                                bcc: ["hello@zwincar.com"],
                                reply_to: "hello@zwincar.com",
                                subject: `Votre réservation ZwinCar & acompte ${acompteEur} € — ${saved.ref}`,
                                text: `${msgBody}\n\nLien Stripe : ${sData.url}`,
                                html,
                            }),
                        });
                        emailSent = eRes.ok;
                    }
                    if (clientPhone) {
                        const wa = await sendWhatsAppDirectText({
                            toPhone: clientPhone,
                            message: `${msgBody}\n\n${sData.url}`,
                        });
                        whatsappSent = Boolean(wa.success && !wa.simulated);
                        if (whatsappSent) {
                            await recordWhatsAppMessagePersistent({
                                phone: clientPhone,
                                sender: "admin",
                                text: `${msgBody}\n\n${sData.url}`,
                                messageId: wa.messageId,
                                status: "delivered",
                            });
                        } else {
                            waFallbackUrl = buildPartnerWhatsAppUrl(clientPhone, `${msgBody}\n\n${sData.url}`);
                        }
                    }
                }
            }

            result = {
                created: true,
                ref: saved.ref,
                cockpitUrl: `/admin/bookings/${saved.ref}`,
                url: stripeUrl,
                acompteEur,
                totalEur,
                emailSent,
                whatsappSent,
                waFallbackUrl,
            };
            auditSummary = `Dossier ${saved.ref} créé (${clientName} · ${vehicleName} · ${totalEur} €${stripeUrl ? ` · Stripe ${acompteEur} € envoyé` : ""})`;
        } else if (actionType === "update_booking") {
            const ref = (body.bookingRef || "").trim().toUpperCase();
            if (!ref || !/^ZW-[A-Z0-9-]+$/.test(ref)) {
                return jsonError("Référence dossier valide requise (ex: ZW-VB1620)", 400);
            }
            const store = getBookingStore();
            const current = await store.get(ref);
            if (!current) return jsonError(`Dossier ${ref} introuvable`, 404);

            const patch = body.bookingPatch || {};
            const next = structuredClone(current);

            if (patch.status && VALID_STATUSES.has(patch.status as BookingStatus)) {
                next.status = patch.status as BookingStatus;
            }
            if (typeof patch.flightNumber === "string") {
                next.client.flightNumber = patch.flightNumber.trim();
            }
            if (typeof patch.notes === "string") {
                next.client.notes = patch.notes.trim();
            }
            const prevPickup = next.rental.pickupDate;
            if (patch.pickupDate) next.rental.pickupDate = patch.pickupDate;
            if (patch.pickupTime) next.rental.pickupTime = patch.pickupTime;
            if (patch.returnDate) next.rental.returnDate = patch.returnDate;
            if (patch.returnTime) next.rental.returnTime = patch.returnTime;
            if (next.rental.pickupDate !== prevPickup) {
                next.lifecycleSent = (next.lifecycleSent || []).filter((k) => !k.endsWith(":j1_pickup"));
            }
            try {
                const days = rentalDays(
                    next.rental.pickupDate,
                    next.rental.pickupTime,
                    next.rental.returnDate,
                    next.rental.returnTime
                );
                next.rental.days = days;
                next.quote.days = days;
            } catch {
                // ignore partial date edits
            }

            if (patch.partnerId) {
                const partner = await getPartnerById(patch.partnerId);
                if (!partner) return jsonError("Partenaire introuvable", 404);
                const sameVendor = current.assignedVendor?.id === partner.id;
                next.assignedVendor = {
                    id: partner.id,
                    name: partner.name,
                    phone: partner.whatsappPhone,
                    email: partner.email || undefined,
                    lang: partner.preferredLang,
                    balanceMad: patch.partnerBalanceMad ?? current.assignedVendor?.balanceMad ?? next.quote.balanceMad,
                    netCostMad: superAdmin
                        ? (patch.partnerNetMad ?? (sameVendor ? current.assignedVendor?.netCostMad : undefined))
                        : sameVendor
                          ? current.assignedVendor?.netCostMad
                          : undefined,
                    pisteAllowed: patch.pisteAllowed ?? partner.pisteAllowed,
                    assignedAt: sameVendor && current.assignedVendor ? current.assignedVendor.assignedAt : now,
                };
            }

            next.updatedAt = now;
            next.events = [
                ...(next.events || []),
                {
                    at: now,
                    type: "copilot_booking_updated",
                    actor: "admin",
                    note: body.body?.trim() || `Dossier mis à jour via Copilot par ${admin.email}`,
                },
            ];
            const saved = await store.save(next, current.version);
            result = { updated: true, ref: saved.ref, status: saved.status, assignedVendor: saved.assignedVendor?.name || null };
            auditSummary = `Dossier ${ref} mis à jour (${saved.status}${saved.assignedVendor ? ` · ${saved.assignedVendor.name}` : ""})`;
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
            const ref = (body.bookingRef || "").trim().toUpperCase();
            if (!ref || !/^ZW-[A-Z0-9-]+$/.test(ref)) {
                return jsonError("Une référence de dossier existante (ZW-...) est obligatoire pour créer un lien Stripe.", 400);
            }

            const store = getBookingStore();
            const current = await store.get(ref);
            if (!current) {
                return jsonError(`Le dossier ${ref} n'existe pas encore dans Supabase — crée d'abord la résa avant de générer le lien Stripe.`, 404);
            }

            const params = new URLSearchParams({
                mode: "payment",
                "line_items[0][price_data][currency]": "eur",
                "line_items[0][price_data][unit_amount]": String(rawAmount * 100),
                "line_items[0][price_data][product_data][name]": `Acompte ZwinCar — ${ref} · ${current.rental.vehicleName}`,
                "line_items[0][price_data][product_data][description]": `${current.rental.hubName} (${current.rental.pickupDate} → ${current.rental.returnDate})`,
                "line_items[0][quantity]": "1",
                success_url: `https://zwincar.com/booking/${ref}?paid=1&token=${current.accessToken}`,
                cancel_url: `https://zwincar.com/booking/${ref}?token=${current.accessToken}`,
                "metadata[booking_ref]": ref,
            });
            const targetEmail = (body.recipientEmail || current.client.email || "").trim();
            if (targetEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
                params.set("customer_email", targetEmail);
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

            // Enregistre la session sur le dossier
            const next = structuredClone(current);
            next.stripeSessionId = sData.id;
            next.updatedAt = now;
            next.events = [
                ...(next.events || []),
                { at: now, type: "copilot_stripe_link", actor: "admin", note: `Lien Stripe LIVE ${rawAmount} € créé via Copilot` },
            ];
            await store.save(next, current.version).catch(() => {});

            // Envoie l'email brandé ZwinCar + bouton Stripe si email présent
            let emailSent = false;
            if (targetEmail && process.env.RESEND_API_KEY) {
                const emailBody = (body.body || "").trim() || `Votre lien sécurisé Stripe d'acompte (${rawAmount} €) pour le dossier ${ref} (${current.rental.vehicleName}).`;
                const html = buildBrandedZwinCarHtml(emailBody, {
                    label: `Régler l'acompte de ${rawAmount} € (Stripe sécurisé)`,
                    url: sData.url,
                });
                const eRes = await fetch("https://api.resend.com/emails", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                    },
                    body: JSON.stringify({
                        from: "ZwinCar <hello@zwincar.com>",
                        to: [targetEmail],
                        bcc: ["hello@zwincar.com"],
                        reply_to: "hello@zwincar.com",
                        subject: `Votre lien d'acompte ZwinCar (${rawAmount} €) — ${ref}`,
                        text: `${emailBody}\n\nLien Stripe : ${sData.url}`,
                        html,
                    }),
                });
                emailSent = eRes.ok;
            }

            // Envoie aussi sur WhatsApp si téléphone présent
            let whatsappSent = false;
            const targetPhone = (body.recipientPhone || current.client.phone || "").trim();
            if (targetPhone) {
                const waMsg = `${(body.body || "").trim() || `Lien d'acompte ZwinCar (${rawAmount} €) — ${ref}`}\n\n${sData.url}`;
                const wa = await sendWhatsAppDirectText({ toPhone: targetPhone, message: waMsg });
                whatsappSent = Boolean(wa.success && !wa.simulated);
                if (whatsappSent) {
                    await recordWhatsAppMessagePersistent({
                        phone: targetPhone,
                        sender: "admin",
                        text: waMsg,
                        messageId: wa.messageId,
                        status: "delivered",
                    });
                }
            }

            result = { url: sData.url, sessionId: sData.id, amountEur: rawAmount, ref, emailSent, whatsappSent };
            auditSummary = `Lien Stripe LIVE ${rawAmount} € créé & envoyé (${ref} · email=${emailSent ? "OK" : "non"}, WA=${whatsappSent ? "OK" : "non"})`;
        } else {
            return jsonError(`Action non supportée: ${actionType}`, 400);
        }

        if (markCompleted && idempotencyKey) {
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
