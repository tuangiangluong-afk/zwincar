"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
    Sparkles,
    Send,
    AlertTriangle,
    CheckCircle2,
    MessageCircle,
    Mail,
    CreditCard,
    BookmarkPlus,
    Trash2,
    Copy,
    Check,
    ExternalLink,
    Brain,
    History,
    Loader2,
} from "lucide-react";
import type { CopilotAnalysisResult, CopilotProposedAction } from "@/lib/copilot-prompt";
import type { CopilotHistoryMessage, CopilotMemoryNote } from "@/lib/copilot-memory";

function CopilotWorkspace() {
    const searchParams = useSearchParams();
    const initialRef = searchParams.get("ref") || "";
    const initialPhone = searchParams.get("phone") || "";
    const initialEmail = searchParams.get("email") || "";
    const initialPrefill = searchParams.get("prefill") || "";

    const [bookingRef, setBookingRef] = useState(initialRef);
    const [clientPhone, setClientPhone] = useState(initialPhone);
    const [clientEmail, setClientEmail] = useState(initialEmail);
    const [inputText, setInputText] = useState(initialPrefill);
    const [model, setModel] = useState<"flash" | "pro">("flash");

    const contextKey = bookingRef.trim()
        ? `booking:${bookingRef.trim().toUpperCase()}`
        : clientPhone.trim()
          ? `phone:${clientPhone.replace(/\D/g, "")}`
          : "global";

    const [isSuperAdmin, setIsSuperAdmin] = useState(true);
    const [dbPersisted, setDbPersisted] = useState<boolean | null>(null);
    const [analyzing, setAnalyzing] = useState(false);
    const [analysis, setAnalysis] = useState<CopilotAnalysisResult | null>(null);
    const [editableActions, setEditableActions] = useState<CopilotProposedAction[]>([]);
    const [execState, setExecState] = useState<
        Record<string, { loading?: boolean; done?: boolean; error?: string; result?: Record<string, unknown> }>
    >({});
    const [history, setHistory] = useState<CopilotHistoryMessage[]>([]);
    const [memoryNotes, setMemoryNotes] = useState<CopilotMemoryNote[]>([]);
    const [newMemoryScope, setNewMemoryScope] = useState("global");
    const [newMemoryText, setNewMemoryText] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const loadContext = async (key: string) => {
        try {
            const res = await fetch(`/api/admin/copilot/analyze?contextKey=${encodeURIComponent(key)}`, {
                cache: "no-store",
            });
            if (!res.ok) return;
            const d = await res.json();
            setHistory(d.history || []);
            setMemoryNotes(d.memoryNotes || []);
            if (typeof d.dbPersisted === "boolean") setDbPersisted(d.dbPersisted);
            if (typeof d.isSuperAdmin === "boolean") setIsSuperAdmin(d.isSuperAdmin);
        } catch {
            // ignore
        }
    };

    useEffect(() => {
        loadContext(contextKey);
    }, [contextKey]);

    const handleAnalyze = async () => {
        if (!inputText.trim() || analyzing) return;
        setAnalyzing(true);
        setError(null);
        setAnalysis(null);
        setEditableActions([]);
        setExecState({});
        try {
            const res = await fetch("/api/admin/copilot/analyze", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    message: inputText,
                    contextKey,
                    bookingRef: bookingRef.trim() || undefined,
                    clientPhone: clientPhone.trim() || undefined,
                    clientEmail: clientEmail.trim() || undefined,
                    model,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur analyse Gemini");
            setAnalysis(data.analysis);
            setEditableActions(data.analysis?.proposedActions || []);
            setHistory(data.history || []);
            if (typeof data.dbPersisted === "boolean") setDbPersisted(data.dbPersisted);
            if (typeof data.isSuperAdmin === "boolean") setIsSuperAdmin(data.isSuperAdmin);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Erreur réseau");
        } finally {
            setAnalyzing(false);
        }
    };

    const handleExecuteAction = async (act: CopilotProposedAction) => {
        if (execState[act.id]?.loading || execState[act.id]?.done) return;
        setExecState((prev) => ({ ...prev, [act.id]: { loading: true } }));
        try {
            const res = await fetch("/api/admin/copilot/execute", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    idempotencyKey: `${contextKey}:${act.id}`,
                    contextKey,
                    type: act.type,
                    recipientName: act.recipientName,
                    recipientPhone: act.recipientPhone,
                    recipientEmail: act.recipientEmail,
                    subject: act.subject,
                    body: act.body,
                    bookingRef: act.bookingRef || bookingRef || undefined,
                    bookingPatch: act.bookingPatch,
                    stripeAmountEur: act.stripeAmountEur,
                    memoryScope: act.memoryScope || contextKey,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Échec exécution");
            if (data.success === false && data.delivered === false) {
                setExecState((prev) => ({
                    ...prev,
                    [act.id]: {
                        done: false,
                        error: data.error || "Fenêtre Meta 24h fermée — utilise le bouton wa.me",
                        result: data.result,
                    },
                }));
                return;
            }
            setExecState((prev) => ({ ...prev, [act.id]: { done: true, result: data.result } }));
            await loadContext(contextKey);
        } catch (e) {
            setExecState((prev) => ({
                ...prev,
                [act.id]: { error: e instanceof Error ? e.message : "Erreur exécution" },
            }));
        }
    };

    const handleAddMemory = async () => {
        if (!newMemoryText.trim()) return;
        try {
            const res = await fetch("/api/admin/copilot/memory", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ scope: newMemoryScope, content: newMemoryText.trim() }),
            });
            if (res.ok) {
                setNewMemoryText("");
                await loadContext(contextKey);
            }
        } catch {
            // ignore
        }
    };

    const handleDeleteMemory = async (id: string) => {
        if (!confirm("Supprimer cette note de la mémoire Copilot ?")) return;
        await fetch(`/api/admin/copilot/memory?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        await loadContext(contextKey);
    };

    const updateActionField = (id: string, patch: Partial<CopilotProposedAction>) => {
        setEditableActions((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    };

    return (
        <div className="max-w-7xl mx-auto space-y-5 pb-12">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                        <Sparkles className="text-[#C9572C]" size={24} />
                        Copilot IA Ops (Validation Humaine)
                    </h1>
                    <p className="text-sm text-slate-500 mt-0.5">
                        Colle un message client ou loueur : l&apos;IA lit Supabase, WhatsApp, Resend, Stripe &amp; ta mémoire Ops, puis propose les actions à valider en 1 clic.
                    </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                    {dbPersisted !== null && (
                        <span
                            className={`px-2.5 py-1 rounded-full font-semibold ${
                                dbPersisted
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-rose-50 text-rose-700 border border-rose-200"
                            }`}
                        >
                            {dbPersisted ? "Mémoire Supabase OK" : "⚠️ Mémoire DB hors-ligne"}
                        </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-mono">
                        Contexte : {contextKey}
                    </span>
                    <select
                        value={model}
                        onChange={(e) => setModel(e.target.value as "flash" | "pro")}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
                    >
                        <option value="flash">Gemini 2.5 Flash (rapide)</option>
                        <option value="pro">Gemini 2.5 Pro (complexe)</option>
                    </select>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Colonne principale (2/3) */}
                <div className="lg:col-span-2 space-y-5">
                    {/* Zone de saisie + ciblage contexte */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                            <input
                                value={bookingRef}
                                onChange={(e) => setBookingRef(e.target.value)}
                                placeholder="Réf dossier (ex: ZW-VB1620)"
                                className="px-3 py-2 border border-slate-200 rounded-lg font-mono"
                            />
                            <input
                                value={clientPhone}
                                onChange={(e) => setClientPhone(e.target.value)}
                                placeholder="Tél WhatsApp (ex: +34...)"
                                className="px-3 py-2 border border-slate-200 rounded-lg font-mono"
                            />
                            <input
                                value={clientEmail}
                                onChange={(e) => setClientEmail(e.target.value)}
                                placeholder="Email client (optionnel)"
                                className="px-3 py-2 border border-slate-200 rounded-lg"
                            />
                        </div>

                        <textarea
                            rows={5}
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            onKeyDown={(e) => {
                                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                                    e.preventDefault();
                                    handleAnalyze();
                                }
                            }}
                            placeholder="Colle ici le message WhatsApp, l'email du client ou la réponse d'Imad/Mustafa... (Cmd+Entrée pour analyser)"
                            className="w-full px-3.5 py-3 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C9572C]/30"
                        />

                        <div className="flex items-center justify-between gap-3">
                            <span className="text-[11px] text-slate-400">
                                Aucun message ni paiement ne part sans ton clic sur « Valider &amp; Envoyer ».
                            </span>
                            <button
                                type="button"
                                onClick={handleAnalyze}
                                disabled={analyzing || !inputText.trim()}
                                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-xl bg-[#C9572C] text-white hover:bg-[#b24b24] disabled:opacity-50 shadow-xs"
                            >
                                {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                                {analyzing ? "Analyse & lecture base en cours..." : "Analyser avec Copilot IA"}
                            </button>
                        </div>

                        {error && (
                            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                                {error}
                            </div>
                        )}
                    </section>

                    {/* Résultat de l'analyse */}
                    {analysis && (
                        <section className="space-y-4">
                            {analysis.warnings.length > 0 && (
                                <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-1.5">
                                    <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5 uppercase">
                                        <AlertTriangle size={14} /> Alertes Ops détectées
                                    </div>
                                    <ul className="list-disc pl-5 text-xs text-amber-900 space-y-1">
                                        {analysis.warnings.map((w, i) => (
                                            <li key={i}>{w}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h2 className="text-sm font-bold text-slate-900">Analyse Copilot</h2>
                                    {analysis.toolsUsed.length > 0 && (
                                        <div className="flex flex-wrap gap-1">
                                            {analysis.toolsUsed.map((t) => (
                                                <span
                                                    key={t}
                                                    className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600"
                                                >
                                                    {t}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                                    {analysis.summary}
                                </div>

                                {analysis.pricing && (
                                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 text-xs">
                                        {analysis.pricing.days != null && (
                                            <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-semibold">
                                                Durée : {analysis.pricing.days} j
                                            </span>
                                        )}
                                        {analysis.pricing.standardEur != null && (
                                            <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-semibold">
                                                Standard : {analysis.pricing.standardEur} €
                                            </span>
                                        )}
                                        {analysis.pricing.serenityEur != null && (
                                            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                                                Pack Sérénité : {analysis.pricing.serenityEur} €
                                            </span>
                                        )}
                                        {isSuperAdmin && analysis.pricing.partnerNetMad != null && (
                                            <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 font-mono font-semibold">
                                                Net Loueur : {analysis.pricing.partnerNetMad} DH
                                            </span>
                                        )}
                                        {isSuperAdmin && analysis.pricing.marginEur != null && (
                                            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
                                                Marge : +{analysis.pricing.marginEur} €
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Cartes d'actions éditables à valider */}
                            {editableActions.length > 0 && (
                                <div className="space-y-3">
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                        Actions proposées — relis, modifie si besoin, puis valide
                                    </h3>
                                    {editableActions.map((act) => {
                                        const st = execState[act.id] || {};
                                        const resWaFallback = st.result?.waFallbackUrl as string | undefined;
                                        const resStripeUrl = st.result?.url as string | undefined;
                                        const icon =
                                            act.type === "email_client" ? (
                                                <Mail size={15} className="text-blue-600" />
                                            ) : act.type === "stripe_link" ? (
                                                <CreditCard size={15} className="text-violet-600" />
                                            ) : act.type === "save_memory_note" ? (
                                                <BookmarkPlus size={15} className="text-amber-600" />
                                            ) : (
                                                <MessageCircle size={15} className="text-emerald-600" />
                                            );

                                        return (
                                            <div
                                                key={act.id}
                                                className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs"
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                                                        {icon}
                                                        <span>{act.title}</span>
                                                    </div>
                                                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                                        {act.type}
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                                    {(act.type === "whatsapp_client" || act.type === "whatsapp_partner") && (
                                                        <input
                                                            value={act.recipientPhone || ""}
                                                            onChange={(e) =>
                                                                updateActionField(act.id, { recipientPhone: e.target.value })
                                                            }
                                                            placeholder="Téléphone destinataire (+212...)"
                                                            className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                                                        />
                                                    )}
                                                    {act.type === "email_client" && (
                                                        <>
                                                            <input
                                                                value={act.recipientEmail || ""}
                                                                onChange={(e) =>
                                                                    updateActionField(act.id, { recipientEmail: e.target.value })
                                                                }
                                                                placeholder="Email destinataire"
                                                                className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                                                            />
                                                            <input
                                                                value={act.subject || ""}
                                                                onChange={(e) =>
                                                                    updateActionField(act.id, { subject: e.target.value })
                                                                }
                                                                placeholder="Objet de l'email"
                                                                className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                                                            />
                                                        </>
                                                    )}
                                                    {act.type === "stripe_link" && (
                                                        <input
                                                            type="number"
                                                            value={act.stripeAmountEur || ""}
                                                            onChange={(e) =>
                                                                updateActionField(act.id, {
                                                                    stripeAmountEur: Number(e.target.value) || 0,
                                                                })
                                                            }
                                                            placeholder="Montant acompte €"
                                                            className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-bold"
                                                        />
                                                    )}
                                                </div>

                                                <textarea
                                                    rows={Math.min(10, Math.max(3, act.body.split("\n").length + 1))}
                                                    value={act.body}
                                                    onChange={(e) => updateActionField(act.id, { body: e.target.value })}
                                                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-sans leading-relaxed"
                                                />

                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                navigator.clipboard?.writeText(act.body);
                                                                setCopiedId(act.id);
                                                                setTimeout(() => setCopiedId(null), 2000);
                                                            }}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                                                        >
                                                            {copiedId === act.id ? <Check size={12} /> : <Copy size={12} />}
                                                            {copiedId === act.id ? "Copié !" : "Copier"}
                                                        </button>
                                                        {(act.waFallbackUrl || resWaFallback) && (
                                                            <a
                                                                href={resWaFallback || act.waFallbackUrl}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                                                            >
                                                                Ouvrir wa.me <ExternalLink size={11} />
                                                            </a>
                                                        )}
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() => handleExecuteAction(act)}
                                                        disabled={st.loading || st.done}
                                                        className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-lg text-white transition disabled:opacity-60 ${
                                                            st.done
                                                                ? "bg-emerald-600"
                                                                : "bg-slate-900 hover:bg-[#C9572C]"
                                                        }`}
                                                    >
                                                        {st.loading ? (
                                                            <Loader2 size={13} className="animate-spin" />
                                                        ) : st.done ? (
                                                            <CheckCircle2 size={13} />
                                                        ) : (
                                                            <Send size={13} />
                                                        )}
                                                        {st.done
                                                            ? "Exécuté & archivé"
                                                            : st.loading
                                                              ? "Envoi..."
                                                              : "Valider & Exécuter"}
                                                    </button>
                                                </div>

                                                {st.error && (
                                                    <div className="text-xs text-rose-600 font-medium">{st.error}</div>
                                                )}
                                                {st.done && resStripeUrl && (
                                                    <div className="text-xs bg-violet-50 border border-violet-200 p-2 rounded-lg flex items-center justify-between gap-2">
                                                        <span className="truncate font-mono text-violet-900">{resStripeUrl}</span>
                                                        <a
                                                            href={resStripeUrl}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="font-bold text-violet-700 shrink-0"
                                                        >
                                                            Ouvrir ↗
                                                        </a>
                                                    </div>
                                                )}
                                                {st.done &&
                                                    (act.type === "whatsapp_client" || act.type === "whatsapp_partner") &&
                                                    st.result?.delivered === false && (
                                                        <div className="text-xs bg-amber-50 border border-amber-200 p-2 rounded-lg text-amber-900">
                                                            Fenêtre Meta 24h expirée — clique sur <strong>Ouvrir wa.me</strong> ci-dessus pour l&apos;envoyer en 1 clic.
                                                        </div>
                                                    )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    )}

                    {/* Historique persistant du contexte */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <History size={15} className="text-[#C9572C]" /> Mémoire Historique ({contextKey})
                        </h2>
                        {history.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">
                                Aucun échange enregistré sur ce contexte pour le moment.
                            </p>
                        ) : (
                            <div className="space-y-2 max-h-80 overflow-y-auto">
                                {[...history].reverse().map((h) => (
                                    <div
                                        key={h.id}
                                        className={`p-3 rounded-lg text-xs border ${
                                            h.role === "action_executed"
                                                ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                                                : h.role === "assistant"
                                                  ? "bg-slate-50 border-slate-200 text-slate-800"
                                                  : "bg-white border-slate-200 text-slate-700"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                                            <span className="font-bold uppercase">{h.role} · {h.actor}</span>
                                            <span>{new Date(h.createdAt).toLocaleString("fr-FR")}</span>
                                        </div>
                                        <div className="whitespace-pre-wrap line-clamp-4">{h.text}</div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>

                {/* Colonne latérale : Mémoire Ops long-terme (1/3) */}
                <div className="space-y-4">
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Brain size={16} className="text-[#C9572C]" /> Mémoire Ops Long-Terme
                        </h2>
                        <p className="text-[11px] text-slate-500">
                            Tout ce qui est noté ici est injecté automatiquement dans le cerveau du Copilot à chaque analyse.
                        </p>

                        {isSuperAdmin ? (
                            <div className="space-y-2 text-xs">
                                <input
                                    value={newMemoryScope}
                                    onChange={(e) => setNewMemoryScope(e.target.value)}
                                    placeholder="Scope (ex: global, hub:agadir, partner:imad)"
                                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                                />
                                <textarea
                                    rows={2}
                                    value={newMemoryText}
                                    onChange={(e) => setNewMemoryText(e.target.value)}
                                    placeholder="Ex: Hicham / Rayhane Cars complet en 4x4 du 14 au 21 janv 2027"
                                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                                />
                                <button
                                    type="button"
                                    onClick={handleAddMemory}
                                    disabled={!newMemoryText.trim()}
                                    className="w-full py-1.5 rounded-lg bg-slate-900 text-white font-semibold hover:bg-[#C9572C] disabled:opacity-40"
                                >
                                    + Mémoriser ce fait
                                </button>
                            </div>
                        ) : (
                            <p className="text-[11px] text-slate-400 italic">
                                Lecture seule (l&apos;ajout/suppression de règles mémoire est réservé au Super Admin).
                            </p>
                        )}

                        <div className="space-y-2 max-h-[520px] overflow-y-auto pt-2 border-t border-slate-100">
                            {memoryNotes.length === 0 ? (
                                <p className="text-xs text-slate-400 italic">Aucune note enregistrée.</p>
                            ) : (
                                memoryNotes.map((n) => (
                                    <div
                                        key={n.id}
                                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex items-start justify-between gap-2"
                                    >
                                        <div className="space-y-0.5 min-w-0">
                                            <span className="inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                                                {n.scope}
                                            </span>
                                            <div className="text-slate-800">{n.content}</div>
                                            <div className="text-[10px] text-slate-400">
                                                {new Date(n.createdAt).toLocaleDateString("fr-FR")} · {n.createdBy}
                                            </div>
                                        </div>
                                        {isSuperAdmin && (
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteMemory(n.id)}
                                                className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                                                title="Supprimer"
                                            >
                                                <Trash2 size={12} />
                                            </button>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
}

export default function AdminCopilotPage() {
    return (
        <Suspense fallback={<div className="p-10 text-center text-slate-500 text-sm">Chargement Copilot IA...</div>}>
            <CopilotWorkspace />
        </Suspense>
    );
}
