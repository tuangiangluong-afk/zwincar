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
    ImagePlus,
    X,
    FilePlus2,
    Paperclip,
} from "lucide-react";
import type {
    CopilotAnalysisResult,
    CopilotNewBookingPayload,
    CopilotProposedAction,
} from "@/lib/copilot-prompt";
import type { CopilotHistoryMessage, CopilotMemoryNote } from "@/lib/copilot-memory";

interface AttachedImage {
    id: string;
    name: string;
    mimeType: string;
    dataUrl: string;
    file: File;
    category: "other" | "license" | "flight" | "passport";
    archivedOnRef?: string;
    archiving?: boolean;
}

function compressImageForVision(file: File, maxDim = 1280, quality = 0.82): Promise<{ dataUrl: string; mimeType: string }> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Lecture image impossible"));
        reader.onload = () => {
            const rawUrl = String(reader.result || "");
            const img = new Image();
            img.onerror = () => resolve({ dataUrl: rawUrl, mimeType: file.type });
            img.onload = () => {
                const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                const w = Math.max(1, Math.round(img.width * scale));
                const h = Math.max(1, Math.round(img.height * scale));
                const canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext("2d");
                if (!ctx) return resolve({ dataUrl: rawUrl, mimeType: file.type });
                ctx.drawImage(img, 0, 0, w, h);
                resolve({ dataUrl: canvas.toDataURL("image/jpeg", quality), mimeType: "image/jpeg" });
            };
            img.src = rawUrl;
        };
        reader.readAsDataURL(file);
    });
}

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
    const [attachedImages, setAttachedImages] = useState<AttachedImage[]>([]);

    const addImageFiles = async (files: FileList | File[]) => {
        const list = Array.from(files).filter((f) =>
            ["image/jpeg", "image/png", "image/webp"].includes(f.type)
        );
        if (list.length === 0) return;
        for (const file of list.slice(0, Math.max(0, 4 - attachedImages.length))) {
            if (file.size > 10 * 1024 * 1024) {
                setError(`Image "${file.name}" trop lourde (max 10 Mo).`);
                continue;
            }
            try {
                const compressed = await compressImageForVision(file);
                setAttachedImages((prev) => [
                    ...prev.slice(0, 3),
                    {
                        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                        name: file.name || "capture.jpg",
                        mimeType: compressed.mimeType,
                        dataUrl: compressed.dataUrl,
                        file,
                        category: "other",
                    },
                ]);
            } catch {
                setError(`Impossible de charger "${file.name}".`);
            }
        }
    };

    const handleArchiveImageToBooking = async (img: AttachedImage) => {
        const ref = bookingRef.trim().toUpperCase();
        if (!ref || !/^ZW-[A-Z0-9-]+$/.test(ref)) {
            setError("Renseigne d'abord une référence dossier valide (ex: ZW-VB1620) en haut pour archiver la pièce jointe.");
            return;
        }
        setAttachedImages((prev) => prev.map((i) => (i.id === img.id ? { ...i, archiving: true } : i)));
        try {
            const fd = new FormData();
            fd.append("file", img.file);
            fd.append("category", img.category);
            fd.append("visibleToVendor", "true");
            const res = await fetch(`/api/admin/bookings/${encodeURIComponent(ref)}/attachments`, {
                method: "POST",
                body: fd,
            });
            const d = await res.json();
            if (!res.ok) throw new Error(d.error || "Erreur upload pièce jointe");
            setAttachedImages((prev) =>
                prev.map((i) => (i.id === img.id ? { ...i, archiving: false, archivedOnRef: ref } : i))
            );
        } catch (e) {
            setError(e instanceof Error ? e.message : "Erreur archivage pièce jointe");
            setAttachedImages((prev) => prev.map((i) => (i.id === img.id ? { ...i, archiving: false } : i)));
        }
    };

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
        if ((!inputText.trim() && attachedImages.length === 0) || analyzing) return;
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
                    images: attachedImages.map((img) => ({
                        name: img.name,
                        mimeType: img.mimeType,
                        data: img.dataUrl.replace(/^data:[^;]+;base64,/, ""),
                    })),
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
                    newBooking: act.newBooking,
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
            if (act.type === "create_booking" && typeof data.result?.ref === "string") {
                setBookingRef(data.result.ref);
            }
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

    const updateNewBookingField = (id: string, patch: Partial<CopilotNewBookingPayload>) => {
        setEditableActions((prev) =>
            prev.map((a) =>
                a.id === id && a.newBooking
                    ? { ...a, newBooking: { ...a.newBooking, ...patch } }
                    : a
            )
        );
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
                            onPaste={(e) => {
                                const items = Array.from(e.clipboardData?.items || []);
                                const files = items
                                    .filter((i) => i.type.startsWith("image/"))
                                    .map((i) => i.getAsFile())
                                    .filter((f): f is File => Boolean(f));
                                if (files.length > 0) addImageFiles(files);
                            }}
                            onKeyDown={(e) => {
                                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                                    e.preventDefault();
                                    handleAnalyze();
                                }
                            }}
                            placeholder="Colle ici le message WhatsApp, l'email du client, la réponse d'Imad/Mustafa, ou colle une capture d'écran (vol, permis) avec Cmd+V..."
                            className="w-full px-3.5 py-3 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#C9572C]/30"
                        />

                        {attachedImages.length > 0 && (
                            <div className="flex flex-wrap gap-2.5 pt-1">
                                {attachedImages.map((img) => (
                                    <div
                                        key={img.id}
                                        className="relative group flex items-center gap-2 p-1.5 pr-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                                    >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={img.dataUrl}
                                            alt={img.name}
                                            className="w-11 h-11 rounded-lg object-cover border border-slate-200"
                                        />
                                        <div className="min-w-0 max-w-[160px]">
                                            <div className="font-semibold text-slate-700 truncate text-[11px]">{img.name}</div>
                                            {img.archivedOnRef ? (
                                                <span className="text-[10px] font-bold text-emerald-700">
                                                    ✓ Archivé sur {img.archivedOnRef}
                                                </span>
                                            ) : bookingRef.trim() ? (
                                                <div className="flex items-center gap-1 mt-0.5">
                                                    <select
                                                        value={img.category}
                                                        onChange={(e) =>
                                                            setAttachedImages((prev) =>
                                                                prev.map((i) =>
                                                                    i.id === img.id
                                                                        ? { ...i, category: e.target.value as AttachedImage["category"] }
                                                                        : i
                                                                )
                                                            )
                                                        }
                                                        className="text-[10px] border border-slate-200 rounded bg-white px-1 py-0.5"
                                                    >
                                                        <option value="other">Autre</option>
                                                        <option value="license">Permis</option>
                                                        <option value="flight">Vol</option>
                                                        <option value="passport">Passeport</option>
                                                    </select>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleArchiveImageToBooking(img)}
                                                        disabled={img.archiving}
                                                        className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#C9572C] hover:underline disabled:opacity-50 shrink-0"
                                                    >
                                                        <Paperclip size={10} />
                                                        {img.archiving ? "..." : "Archiver"}
                                                    </button>
                                                </div>
                                            ) : (
                                                <span className="text-[10px] text-slate-400">Prêt pour Vision IA</span>
                                            )}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setAttachedImages((prev) => prev.filter((i) => i.id !== img.id))
                                            }
                                            className="p-1 text-slate-400 hover:text-rose-600"
                                            title="Retirer l'image"
                                        >
                                            <X size={13} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer">
                                    <ImagePlus size={14} className="text-[#C9572C]" />
                                    Joindre photo (permis / vol)
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        multiple
                                        className="hidden"
                                        onChange={(e) => {
                                            if (e.target.files) addImageFiles(e.target.files);
                                            e.target.value = "";
                                        }}
                                    />
                                </label>
                                <span className="text-[11px] text-slate-400 hidden sm:inline">
                                    Rien ne part sans ton clic sur « Valider &amp; Exécuter ».
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={handleAnalyze}
                                disabled={analyzing || (!inputText.trim() && attachedImages.length === 0)}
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
                                        const resCockpitUrl = st.result?.cockpitUrl as string | undefined;
                                        const resCreatedRef = st.result?.ref as string | undefined;
                                        const icon =
                                            act.type === "email_client" ? (
                                                <Mail size={15} className="text-blue-600" />
                                            ) : act.type === "create_booking" ? (
                                                <FilePlus2 size={15} className="text-[#C9572C]" />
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
                                                    {act.type === "create_booking" && act.newBooking && (
                                                        <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                                                            <input
                                                                value={act.newBooking.clientName || ""}
                                                                onChange={(e) =>
                                                                    updateNewBookingField(act.id, { clientName: e.target.value })
                                                                }
                                                                placeholder="Nom client"
                                                                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-semibold"
                                                            />
                                                            <input
                                                                value={act.newBooking.clientEmail || ""}
                                                                onChange={(e) =>
                                                                    updateNewBookingField(act.id, { clientEmail: e.target.value })
                                                                }
                                                                placeholder="Email client"
                                                                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                                                            />
                                                            <input
                                                                value={act.newBooking.clientPhone || ""}
                                                                onChange={(e) =>
                                                                    updateNewBookingField(act.id, { clientPhone: e.target.value })
                                                                }
                                                                placeholder="Tél WhatsApp"
                                                                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono"
                                                            />
                                                            <input
                                                                value={act.newBooking.vehicleName || ""}
                                                                onChange={(e) =>
                                                                    updateNewBookingField(act.id, { vehicleName: e.target.value })
                                                                }
                                                                placeholder="Véhicule (ex: Dacia Duster 4x4)"
                                                                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-semibold"
                                                            />
                                                            <input
                                                                value={`${act.newBooking.pickupDate || ""} ${act.newBooking.pickupTime || "10:00"}`}
                                                                onChange={(e) => {
                                                                    const [d, t] = e.target.value.split(" ");
                                                                    updateNewBookingField(act.id, {
                                                                        pickupDate: d || "",
                                                                        pickupTime: t || act.newBooking?.pickupTime || "10:00",
                                                                    });
                                                                }}
                                                                placeholder="Départ YYYY-MM-DD HH:MM"
                                                                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono"
                                                            />
                                                            <input
                                                                value={`${act.newBooking.returnDate || ""} ${act.newBooking.returnTime || "10:00"}`}
                                                                onChange={(e) => {
                                                                    const [d, t] = e.target.value.split(" ");
                                                                    updateNewBookingField(act.id, {
                                                                        returnDate: d || "",
                                                                        returnTime: t || act.newBooking?.returnTime || "10:00",
                                                                    });
                                                                }}
                                                                placeholder="Retour YYYY-MM-DD HH:MM"
                                                                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono"
                                                            />
                                                            <input
                                                                value={act.newBooking.pickupHub || "marrakech"}
                                                                onChange={(e) =>
                                                                    updateNewBookingField(act.id, { pickupHub: e.target.value })
                                                                }
                                                                placeholder="Hub départ (marrakech, agadir...)"
                                                                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono"
                                                            />
                                                            <input
                                                                type="number"
                                                                value={act.newBooking.totalEur || ""}
                                                                onChange={(e) =>
                                                                    updateNewBookingField(act.id, {
                                                                        totalEur: Number(e.target.value) || 0,
                                                                    })
                                                                }
                                                                placeholder="Total €"
                                                                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-bold"
                                                            />
                                                            <div className="flex flex-wrap items-center gap-3 px-1">
                                                                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={Boolean(act.newBooking.serenityPack)}
                                                                        onChange={(e) =>
                                                                            updateNewBookingField(act.id, {
                                                                                serenityPack: e.target.checked,
                                                                            })
                                                                        }
                                                                    />
                                                                    Sérénité (0 €)
                                                                </label>
                                                                {isSuperAdmin && (
                                                                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 cursor-pointer">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={Boolean(act.newBooking.sendStripeLink)}
                                                                            onChange={(e) =>
                                                                                updateNewBookingField(act.id, {
                                                                                    sendStripeLink: e.target.checked,
                                                                                })
                                                                            }
                                                                        />
                                                                        + Lien Stripe 20 %
                                                                    </label>
                                                                )}
                                                            </div>
                                                        </div>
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
                                                {st.done && resCockpitUrl && resCreatedRef && (
                                                    <div className="text-xs bg-emerald-50 border border-emerald-200 p-2 rounded-lg flex items-center justify-between gap-2">
                                                        <span className="font-bold text-emerald-900">
                                                            Dossier {resCreatedRef} créé dans Supabase !
                                                        </span>
                                                        <a
                                                            href={resCockpitUrl}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="font-bold text-emerald-700 hover:underline shrink-0"
                                                        >
                                                            Ouvrir le cockpit {resCreatedRef} ↗
                                                        </a>
                                                    </div>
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
