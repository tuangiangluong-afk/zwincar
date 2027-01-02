/**
 * Outils SERVEUR EN LECTURE SEULE pour le ZwinCar AI Ops Copilot (Gemini Function Calling).
 * Aucun de ces outils n'écrit en base ni n'envoie d'email/WhatsApp : toutes les actions
 * sortantes passent par /api/admin/copilot/execute après validation humaine explicite.
 */

import { getBookingStore } from "./booking-store.ts";
import { quoteBooking } from "./booking-engine.ts";
import { VEHICLE_FLEET } from "./morocco-data.ts";
import { getDeliveryFeeForCity, listPartners } from "./partner-store.ts";
import { getAllWhatsAppThreadsPersistent } from "./whatsapp-chat-store.ts";
import { listCopilotMemoryNotes } from "./copilot-memory.ts";

export const GEMINI_TOOL_DECLARATIONS = [
    {
        name: "get_booking_context",
        description:
            "Recherche les réservations ZwinCar dans Supabase par référence (ZW-...), téléphone, email ou nom client.",
        parameters: {
            type: "OBJECT",
            properties: {
                query: {
                    type: "STRING",
                    description: "Référence ZW-..., numéro de téléphone, email ou nom du client.",
                },
            },
            required: ["query"],
        },
    },
    {
        name: "get_whatsapp_history",
        description:
            "Récupère les 15 derniers messages WhatsApp d'un client depuis Supabase whatsapp_threads.",
        parameters: {
            type: "OBJECT",
            properties: {
                phone: {
                    type: "STRING",
                    description: "Numéro de téléphone du client (ex: +34652492736 ou 34652492736).",
                },
            },
            required: ["phone"],
        },
    },
    {
        name: "list_partners_for_hub",
        description:
            "Liste les agences partenaires ZwinCar enregistrées dans Supabase avec leur ville d'origine, frais de livraison estimés pour la ville demandée, tarifs NET de référence, caution et politique pistes.",
        parameters: {
            type: "OBJECT",
            properties: {
                citySlug: {
                    type: "STRING",
                    description: "Ville cible en minuscule (ex: marrakech, agadir, casablanca, rabat, nador, tanger, ouarzazate).",
                },
            },
        },
    },
    {
        name: "calculate_official_quote",
        description:
            "Calcule le devis officiel ZwinCar (jours exacts selon règle 24h + 59min, saison, remise longue durée, Standard vs Pack Sérénité, acompte 20 %) via le moteur booking-engine.ts.",
        parameters: {
            type: "OBJECT",
            properties: {
                vehicleQuery: {
                    type: "STRING",
                    description: "ID ou nom du véhicule (ex: dacia-duster-4x4, hyundai-tucson-auto, volkswagen-t-roc, dacia-logan, toyota-hilux-4x4).",
                },
                pickupDate: { type: "STRING", description: "Date départ YYYY-MM-DD" },
                pickupTime: { type: "STRING", description: "Heure départ HH:MM (défaut 10:00)" },
                returnDate: { type: "STRING", description: "Date retour YYYY-MM-DD" },
                returnTime: { type: "STRING", description: "Heure retour HH:MM (défaut 10:00)" },
                pickupHub: { type: "STRING", description: "Hub départ (ex: marrakech)" },
                returnHub: { type: "STRING", description: "Hub retour (optionnel)" },
            },
            required: ["vehicleQuery", "pickupDate", "returnDate", "pickupHub"],
        },
    },
    {
        name: "get_recent_emails",
        description:
            "Vérifie dans Resend les derniers emails envoyés à une adresse email (confirmations, remboursements, devis).",
        parameters: {
            type: "OBJECT",
            properties: {
                email: { type: "STRING", description: "Adresse email du client ou partenaire." },
            },
            required: ["email"],
        },
    },
    {
        name: "check_stripe_session",
        description: "Vérifie en direct sur Stripe si une session Checkout (cs_live_...) a été payée ou non.",
        parameters: {
            type: "OBJECT",
            properties: {
                sessionId: { type: "STRING", description: "ID de session Stripe (cs_live_...)." },
            },
            required: ["sessionId"],
        },
    },
    {
        name: "search_memory_notes",
        description: "Recherche dans la mémoire métier long-terme du Copilot (dispos partenaires, règles, historique).",
        parameters: {
            type: "OBJECT",
            properties: {
                query: { type: "STRING", description: "Mot-clé (ex: agadir, imad, mustafa, duster, dakar)." },
            },
        },
    },
];

export async function executeCopilotReadTool(
    name: string,
    args: Record<string, unknown>,
    options: { isSuperAdmin: boolean }
): Promise<unknown> {
    if (name === "get_booking_context") {
        const q = String(args.query || "").trim().toLowerCase();
        if (q.length < 3) return { count: 0, bookings: [], error: "Requête trop courte (3 caractères min.)" };
        const qDigits = q.replace(/\D/g, "");
        const all = await getBookingStore().list();
        const matches = all
            .filter((b) => {
                if (b.ref.toLowerCase().includes(q)) return true;
                if (b.client.email?.toLowerCase().includes(q)) return true;
                if (b.client.fullName?.toLowerCase().includes(q)) return true;
                const pDigits = (b.client.phone || "").replace(/\D/g, "");
                if (qDigits.length >= 6 && pDigits.includes(qDigits)) return true;
                return false;
            })
            .slice(0, 6)
            .map((b) => ({
                ref: b.ref,
                status: b.status,
                client: b.client,
                rental: b.rental,
                quote: {
                    days: b.quote.days,
                    totalEur: b.quote.totalEur,
                    acompteEur: b.quote.acompteEur,
                    balanceEur: b.quote.balanceEur,
                    balanceMad: b.quote.balanceMad,
                    hasZeroDeposit: b.quote.hasZeroDeposit,
                    depositEur: b.quote.depositEur,
                    upsells: b.quote.upsells,
                },
                paidEur: b.paidEur,
                stripeSessionId: options.isSuperAdmin ? b.stripeSessionId : undefined,
                assignedVendor: b.assignedVendor
                    ? {
                          ...b.assignedVendor,
                          netCostMad: options.isSuperAdmin ? b.assignedVendor.netCostMad : undefined,
                      }
                    : null,
                attachmentsCount: (b.attachments || []).length,
                // Confidentialité PII : ne jamais envoyer le n° de permis ni les fichiers KYC à Gemini
                kyc: b.kyc ? { verified: b.kyc.verified, driverAge: b.kyc.driverAge } : null,
                recentEvents: (b.events || []).slice(-5),
            }));
        return { count: matches.length, bookings: matches };
    }

    if (name === "get_whatsapp_history") {
        const digits = String(args.phone || "").replace(/\D/g, "");
        if (digits.length < 6) return { found: false, messages: [] };
        const { threads } = await getAllWhatsAppThreadsPersistent();
        const thread = threads.find((t) => t.phone.replace(/\D/g, "").includes(digits) || digits.includes(t.phone.replace(/\D/g, "")));
        if (!thread) return { found: false, messages: [] };
        return {
            found: true,
            phone: thread.phone,
            customerName: thread.customerName,
            messages: (thread.messages || []).slice(-15).map((m) => ({
                sender: m.sender,
                timestamp: m.timestamp,
                text: m.text,
            })),
        };
    }

    if (name === "list_partners_for_hub") {
        const citySlug = String(args.citySlug || "").trim().toLowerCase();
        const partners = await listPartners();
        return {
            targetCity: citySlug || "all",
            partners: partners.map((p) => ({
                id: p.id,
                name: p.name,
                citySlug: p.citySlug,
                managerName: p.managerName,
                whatsappPhone: p.whatsappPhone,
                email: p.email,
                preferredLang: p.preferredLang,
                status: p.status,
                acceptsZeroDeposit: p.acceptsZeroDeposit,
                depositStandardMad: p.depositStandardMad,
                pisteAllowed: p.pisteAllowed,
                pisteNotes: p.pisteNotes,
                defaultRates: options.isSuperAdmin ? p.defaultRates : undefined,
                deliveryEstimateForTargetCity: citySlug ? getDeliveryFeeForCity(p, citySlug) : null,
                internalNotes: options.isSuperAdmin ? p.internalNotes : undefined,
            })),
        };
    }

    if (name === "calculate_official_quote") {
        const vq = String(args.vehicleQuery || "").trim().toLowerCase();
        const vehicle =
            VEHICLE_FLEET.find((v) => v.id.toLowerCase() === vq) ||
            VEHICLE_FLEET.find((v) => v.name.toLowerCase().includes(vq) || v.model.toLowerCase().includes(vq)) ||
            VEHICLE_FLEET.find((v) => vq.includes(v.model.toLowerCase()));

        if (!vehicle) {
            return {
                error: `Véhicule "${args.vehicleQuery}" absent du catalogue ZwinCar.`,
                availableCatalogSample: VEHICLE_FLEET.map((v) => ({
                    id: v.id,
                    name: v.name,
                    dailyPriceEur: v.dailyPriceEur,
                    transmission: v.transmission,
                })),
            };
        }

        const pickupDate = String(args.pickupDate || "");
        const pickupTime = String(args.pickupTime || "10:00");
        const returnDate = String(args.returnDate || "");
        const returnTime = String(args.returnTime || "10:00");
        const pickupHub = String(args.pickupHub || "marrakech").toLowerCase();
        const returnHub = args.returnHub ? String(args.returnHub).toLowerCase() : pickupHub;

        try {
            const rate = {
                id: vehicle.id,
                name: vehicle.name,
                dailyPriceEur: vehicle.dailyPriceEur,
                dailyPriceMad: vehicle.dailyPriceMad,
                transmission: vehicle.transmission,
                seats: vehicle.seats,
            };
            const standard = quoteBooking({
                vehicle: rate,
                pickupDate,
                pickupTime,
                returnDate,
                returnTime,
                pickupHub,
                returnHub,
                upsells: [],
            });
            const serenity = quoteBooking({
                vehicle: rate,
                pickupDate,
                pickupTime,
                returnDate,
                returnTime,
                pickupHub,
                returnHub,
                upsells: ["franchise-zero"],
            });
            return {
                vehicle: { id: vehicle.id, name: vehicle.name, transmission: vehicle.transmission, dailyPriceEur: vehicle.dailyPriceEur },
                days: standard.days,
                seasonLabel: standard.seasonLabel,
                standard: {
                    totalEur: standard.totalEur,
                    totalMad: standard.totalMad,
                    acompteEur: standard.acompteEur,
                    balanceEur: standard.balanceEur,
                    balanceMad: standard.balanceMad,
                    depositEur: standard.depositEur,
                },
                serenity: {
                    totalEur: serenity.totalEur,
                    totalMad: serenity.totalMad,
                    acompteEur: serenity.acompteEur,
                    balanceEur: serenity.balanceEur,
                    balanceMad: serenity.balanceMad,
                    depositEur: 0,
                },
            };
        } catch (err) {
            return { error: err instanceof Error ? err.message : "Erreur calcul devis" };
        }
    }

    if (name === "get_recent_emails") {
        const email = String(args.email || "").trim().toLowerCase();
        const apiKey = process.env.RESEND_API_KEY;
        if (!apiKey || !email) return { count: 0, emails: [] };
        try {
            const res = await fetch("https://api.resend.com/emails?limit=100", {
                headers: { Authorization: `Bearer ${apiKey}` },
                cache: "no-store",
            });
            if (!res.ok) return { count: 0, emails: [] };
            const d = (await res.json()) as {
                data?: Array<{ id: string; created_at: string; to: string[]; subject: string; last_event: string }>;
            };
            const matches = (d.data || [])
                .filter((e) => (e.to || []).some((t) => t.toLowerCase().includes(email)))
                .slice(0, 10)
                .map((e) => ({
                    created_at: e.created_at,
                    to: e.to,
                    subject: e.subject,
                    status: e.last_event,
                }));
            return { count: matches.length, emails: matches };
        } catch {
            return { count: 0, emails: [] };
        }
    }

    if (name === "check_stripe_session") {
        if (!options.isSuperAdmin) return { error: "Réservé au Super Admin" };
        const sessionId = String(args.sessionId || "").trim();
        const stripeKey = process.env.STRIPE_SECRET_KEY;
        if (!stripeKey || !sessionId) return { error: "Stripe non configuré ou sessionId manquant" };
        try {
            const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
                headers: { Authorization: `Bearer ${stripeKey}` },
                cache: "no-store",
            });
            const d = (await res.json()) as { payment_status?: string; status?: string; amount_total?: number; error?: { message?: string } };
            if (!res.ok) return { error: d.error?.message || "Session introuvable" };
            return {
                paymentStatus: d.payment_status,
                status: d.status,
                amountEur: d.amount_total ? Math.round(d.amount_total / 100) : 0,
            };
        } catch {
            return { error: "Erreur réseau Stripe" };
        }
    }

    if (name === "search_memory_notes") {
        const q = String(args.query || "").trim().toLowerCase();
        const notes = await listCopilotMemoryNotes(50);
        const filtered = q
            ? notes.filter((n) => n.content.toLowerCase().includes(q) || n.scope.toLowerCase().includes(q))
            : notes.slice(0, 20);
        return { count: filtered.length, notes: filtered };
    }

    return { error: `Outil inconnu: ${name}` };
}
