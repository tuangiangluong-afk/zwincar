"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
    Inbox,
    MessageCircle,
    FileText,
    Mail,
    Search,
    RefreshCw,
    AlertCircle,
    ExternalLink,
    Plus,
    CheckCircle2,
    Sparkles,
} from "lucide-react";
import ManualBookingModal, { type ManualBookingInitialValues } from "../ManualBookingModal";
import type { UnifiedDemandItem } from "@/app/api/admin/demands/route";

export default function AdminInboxPage() {
    const [demands, setDemands] = useState<UnifiedDemandItem[]>([]);
    const [stats, setStats] = useState({ total: 0, needsReply: 0, whatsappCount: 0, emailCount: 0, unassignedBookings: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [filter, setFilter] = useState<"all" | "urgent" | "whatsapp" | "email" | "booking">("all");
    const [search, setSearch] = useState("");
    const [showManualModal, setShowManualModal] = useState(false);
    const [prefill, setPrefill] = useState<ManualBookingInitialValues | undefined>(undefined);
    const [agencies, setAgencies] = useState<Array<{ id: string; agencyName: string; cityHub: string; status: string }>>([]);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const [res, pRes] = await Promise.all([
                fetch("/api/admin/demands", { cache: "no-store" }),
                fetch("/api/admin/partners", { cache: "no-store" }),
            ]);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur chargement");
            setDemands(data.demands || []);
            if (data.stats) setStats(data.stats);
            if (pRes.ok) {
                const pData = await pRes.json();
                setAgencies(
                    (pData.partners || []).map((p: { id: string; name: string; citySlug: string; status: string }) => ({
                        id: p.id,
                        agencyName: p.name,
                        cityHub: p.citySlug,
                        status: p.status,
                    }))
                );
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : "Erreur réseau");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return demands.filter((d) => {
            if (filter === "urgent" && !d.needsReply) return false;
            if (filter === "whatsapp" && d.channel !== "whatsapp") return false;
            if (filter === "email" && d.channel !== "email") return false;
            if (filter === "booking" && d.channel !== "booking") return false;
            if (!q) return true;
            return (
                d.clientName.toLowerCase().includes(q) ||
                d.phone.toLowerCase().includes(q) ||
                (d.email || "").toLowerCase().includes(q) ||
                (d.bookingRef || "").toLowerCase().includes(q) ||
                d.summary.toLowerCase().includes(q)
            );
        });
    }, [demands, filter, search]);

    return (
        <div className="max-w-7xl mx-auto space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                        <Inbox className="text-[#C9572C]" size={26} />
                        Boîte Demandes Unifiée (WhatsApp + Dossiers)
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Toutes les demandes clients entrantes, les réponses en attente et les dossiers à attribuer en un coup d&apos;œil.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={load}
                        className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    >
                        <RefreshCw size={15} /> Actualiser
                    </button>
                    <button
                        onClick={() => {
                            setPrefill(undefined);
                            setShowManualModal(true);
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#C9572C] text-white hover:bg-[#b24b24]"
                    >
                        <Plus size={16} /> Créer une résa
                    </button>
                </div>
            </div>

            {/* KPI cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                    <div className="text-xs font-semibold text-slate-500 uppercase">Total flux</div>
                    <div className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</div>
                </div>
                <div className="bg-rose-50 p-4 rounded-xl border border-rose-200">
                    <div className="text-xs font-semibold text-rose-700 uppercase">À traiter / Répondre</div>
                    <div className="text-2xl font-bold text-rose-800 mt-1">{stats.needsReply}</div>
                </div>
                <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200">
                    <div className="text-xs font-semibold text-emerald-700 uppercase">Threads WhatsApp</div>
                    <div className="text-2xl font-bold text-emerald-800 mt-1">{stats.whatsappCount}</div>
                </div>
                <div className="bg-amber-50 p-4 rounded-xl border border-amber-200">
                    <div className="text-xs font-semibold text-amber-800 uppercase">Confirmés non attribués</div>
                    <div className="text-2xl font-bold text-amber-900 mt-1">{stats.unassignedBookings}</div>
                </div>
            </div>

            {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                    {error}
                </div>
            )}

            {/* Filtres */}
            <div className="flex flex-wrap items-center gap-3 bg-white p-4 rounded-xl border border-slate-200">
                <div className="flex items-center gap-1.5">
                    {[
                        { id: "all", label: "Tout" },
                        { id: "urgent", label: `À traiter (${stats.needsReply})` },
                        { id: "whatsapp", label: `WhatsApp (${stats.whatsappCount})` },
                        { id: "email", label: `Emails (${stats.emailCount || 0})` },
                        { id: "booking", label: "Dossiers résa" },
                    ].map((t) => (
                        <button
                            key={t.id}
                            onClick={() => setFilter(t.id as typeof filter)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                                filter === t.id
                                    ? "bg-slate-900 text-white"
                                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
                <div className="relative flex-1 min-w-[220px]">
                    <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filtrer par client, tél, ref ZW-, ville, message..."
                        className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                </div>
            </div>

            {/* Liste */}
            {loading ? (
                <div className="text-center py-12 text-slate-500 text-sm">Chargement de la boîte unifiée...</div>
            ) : filtered.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
                    Aucune demande pour ce filtre.
                </div>
            ) : (
                <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                    {filtered.map((d) => {
                        const cleanPhone = d.phone.replace(/\D/g, "");
                        return (
                            <div
                                key={d.id}
                                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                            >
                                <div className="space-y-1 min-w-0 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        {d.channel === "whatsapp" ? (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                                                <MessageCircle size={11} /> WhatsApp
                                            </span>
                                        ) : d.channel === "email" ? (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-100 text-violet-800">
                                                <Mail size={11} /> Email site
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-800">
                                                <FileText size={11} /> Dossier
                                            </span>
                                        )}
                                        <span className="font-bold text-sm text-slate-900">{d.clientName}</span>
                                        {d.phone && <span className="text-xs text-slate-500 font-mono">{d.phone}</span>}
                                        {d.bookingRef && (
                                            <Link
                                                href={`/admin/bookings/${encodeURIComponent(d.bookingRef)}`}
                                                className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-white hover:bg-[#C9572C]"
                                            >
                                                {d.bookingRef}
                                            </Link>
                                        )}
                                        {d.needsReply && (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                                                <AlertCircle size={11} /> À traiter
                                            </span>
                                        )}
                                        {d.assignedVendorName && (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                                <CheckCircle2 size={11} /> {d.assignedVendorName}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-600 line-clamp-2">{d.summary}</p>
                                    <div className="text-[11px] text-slate-400 flex items-center gap-3">
                                        <span>{new Date(d.updatedAt).toLocaleString("fr-FR")}</span>
                                        {d.dates && <span>{d.dates}</span>}
                                        {d.hub && <span className="capitalize">{d.hub}</span>}
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    <Link
                                        href={`/admin/copilot?${new URLSearchParams({
                                            ...(d.bookingRef ? { ref: d.bookingRef } : {}),
                                            ...(d.phone ? { phone: d.phone } : {}),
                                            ...(d.email ? { email: d.email } : {}),
                                            prefill: `Client ${d.clientName} (${d.phone || d.email || ""}) : ${d.summary}`,
                                        }).toString()}`}
                                        className="px-2.5 py-1.5 text-xs font-bold rounded-lg bg-[#C9572C]/10 text-[#C9572C] border border-[#C9572C]/30 hover:bg-[#C9572C]/20 inline-flex items-center gap-1"
                                        title="Analyser avec Copilot IA"
                                    >
                                        <Sparkles size={12} /> IA
                                    </Link>
                                    {cleanPhone && (
                                        <Link
                                            href={`/admin/whatsapp?phone=${cleanPhone}`}
                                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 inline-flex items-center gap-1"
                                        >
                                            <MessageCircle size={13} /> Répondre
                                        </Link>
                                    )}
                                    {d.bookingRef ? (
                                        <Link
                                            href={`/admin/bookings/${encodeURIComponent(d.bookingRef)}`}
                                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-[#C9572C] inline-flex items-center gap-1"
                                        >
                                            Ouvrir fiche <ExternalLink size={12} />
                                        </Link>
                                    ) : (
                                        <button
                                            onClick={() => {
                                                setPrefill({
                                                    clientName: d.clientName,
                                                    clientPhone: d.phone,
                                                    clientEmail: d.email || "",
                                                    pickupHub: d.hub || "marrakech",
                                                    notes: d.summary.slice(0, 300),
                                                });
                                                setShowManualModal(true);
                                            }}
                                            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
                                        >
                                            + Convertir en résa
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {showManualModal && (
                <ManualBookingModal
                    agencies={agencies}
                    initialValues={prefill}
                    onClose={() => {
                        setShowManualModal(false);
                        setPrefill(undefined);
                    }}
                    onCreated={() => {
                        setShowManualModal(false);
                        setPrefill(undefined);
                        load();
                    }}
                />
            )}
        </div>
    );
}
