"use client";

import React, { useState, useMemo } from "react";
import { X, Send, Copy, Check, ExternalLink } from "lucide-react";
import {
    agencyServesHub,
    buildPartnerDispatchMessage,
    buildPartnerWhatsAppUrl,
    type DispatchPayload,
} from "@/lib/vendor-dispatch";

export interface PartnerOption {
    id: string;
    agencyName: string;
    cityHub: string;
    servedHubs?: string[];
    preferredLang?: "fr" | "ar";
    managerName: string;
    managerPhone: string;
    dispatchPhone247?: string;
    managerEmail: string;
    status: string;
}

export interface AssignableBooking extends DispatchPayload {
    pickupHub?: string;
    assignedVendor?: {
        id: string;
        name: string;
        phone: string;
        lang: "fr" | "ar";
        balanceMad?: number;
        assignedAt: string;
    } | null;
}

export default function AssignPartnerModal({
    booking,
    agencies,
    onClose,
    onAssigned,
}: {
    booking: AssignableBooking;
    agencies: PartnerOption[];
    onClose: () => void;
    onAssigned: (msg: string) => void;
}) {
    const [showAll, setShowAll] = useState(false);

    const visibleAgencies = useMemo(() => {
        const real = agencies.filter(
            (a) => a.id !== "vnd-atlas-drive" && a.id !== "vnd-locapartoo-marrakech" && a.status !== "suspended"
        );
        const matching = real.filter((a) => agencyServesHub(a, booking.pickupHub || booking.hubName || ""));
        const list = showAll ? real : matching.length > 0 ? matching : real;
        return list.sort((a, b) => {
            const aActive = a.status === "active" ? 0 : 1;
            const bActive = b.status === "active" ? 0 : 1;
            return aActive - bActive;
        });
    }, [agencies, booking, showAll]);

    const initialAgency =
        visibleAgencies.find((a) => a.id === booking.assignedVendor?.id) || visibleAgencies[0];
    const [agencyId, setAgencyId] = useState<string>(initialAgency?.id || "");
    const selectedAgency = agencies.find((a) => a.id === agencyId) || initialAgency;

    const [lang, setLang] = useState<"fr" | "ar">(
        booking.assignedVendor?.lang || selectedAgency?.preferredLang || "fr"
    );
    const [balanceMadInput, setBalanceMadInput] = useState<string>(
        String(booking.assignedVendor?.balanceMad ?? booking.balanceMad)
    );
    const [sending, setSending] = useState(false);
    const [copied, setCopied] = useState(false);
    const [feedback, setFeedback] = useState<string | null>(null);

    const balanceMad = Math.max(0, Math.round(Number(balanceMadInput) || 0));
    const balanceEur = Math.round(balanceMad / 11);

    const previewMessage = useMemo(
        () =>
            buildPartnerDispatchMessage(
                { ...booking, balanceMad, balanceEur },
                lang,
                selectedAgency?.managerName || selectedAgency?.agencyName
            ),
        [booking, balanceMad, balanceEur, lang, selectedAgency]
    );

    const targetPhone = selectedAgency?.dispatchPhone247 || selectedAgency?.managerPhone || "";
    const waUrl = targetPhone ? buildPartnerWhatsAppUrl(targetPhone, previewMessage) : null;
    const hasRealEmail = Boolean(
        selectedAgency?.managerEmail &&
            selectedAgency.managerEmail.includes("@") &&
            !selectedAgency.managerEmail.endsWith(".local")
    );

    const handleSelectAgency = (a: PartnerOption) => {
        setAgencyId(a.id);
        setLang(a.preferredLang === "ar" ? "ar" : "fr");
    };

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(previewMessage);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // ignore
        }
    };

    const handleSend = async (channel: "both" | "email" | "whatsapp") => {
        if (!selectedAgency) return;
        setSending(true);
        setFeedback(null);
        try {
            const res = await fetch(
                `/api/admin/bookings/${encodeURIComponent(booking.ref)}/notify-vendor`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        agencyId: selectedAgency.id,
                        lang,
                        channel,
                        customBalanceMad: balanceMad,
                    }),
                }
            );
            const data = await res.json();
            if (!res.ok) {
                setFeedback(`Erreur : ${data.error || "Échec d'envoi"}`);
                return;
            }
            const parts = [
                `Attribué à ${selectedAgency.agencyName} (${lang.toUpperCase()})`,
                data.emailSent ? "Email OK" : null,
                data.whatsappSent ? "WhatsApp API OK" : data.whatsappError ? `WA bloqué (${data.whatsappError})` : null,
            ].filter(Boolean);
            onAssigned(parts.join(" · "));
            onClose();
        } catch {
            setFeedback("Erreur réseau.");
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-xl rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <div>
                        <h3 className="text-base font-black text-slate-900">
                            Attribuer {booking.ref} · {booking.hubName}
                        </h3>
                        <p className="text-xs text-slate-500">
                            {booking.vehicleName} · {booking.pickupDate} → {booking.returnDate} ({booking.days}j)
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-8 w-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                    >
                        <X size={16} />
                    </button>
                </div>

                <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                    {/* Choix partenaire */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                Loueurs desservant {booking.hubName}
                            </span>
                            <button
                                type="button"
                                onClick={() => setShowAll((v) => !v)}
                                className="text-[11px] font-bold text-[#C9572C] hover:underline cursor-pointer"
                            >
                                {showAll ? "Filtrer sur ce hub" : "Voir tous les partenaires"}
                            </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {visibleAgencies.map((a) => {
                                const selected = a.id === selectedAgency?.id;
                                const hubs = a.servedHubs?.length ? a.servedHubs : [a.cityHub];
                                return (
                                    <button
                                        key={a.id}
                                        type="button"
                                        onClick={() => handleSelectAgency(a)}
                                        className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                                            selected
                                                ? "border-[#C9572C] bg-[#C9572C]/5"
                                                : "border-slate-200 hover:border-slate-300 bg-white"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-black text-slate-900 truncate">
                                                {a.managerName || a.agencyName}
                                            </span>
                                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                                                {a.preferredLang === "ar" ? "AR" : "FR"}
                                            </span>
                                        </div>
                                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                            {a.agencyName}
                                        </div>
                                        <div className="text-[10px] font-mono text-slate-400 mt-1">
                                            {hubs.map((h) => h.slice(0, 3).toUpperCase()).join(" · ")}
                                            {a.status === "onboarding" ? " · prospect" : ""}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Langue + Solde cash */}
                    <div className="flex flex-wrap items-end gap-4">
                        <div>
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Langue du message
                            </div>
                            <div className="inline-flex rounded-xl border border-slate-200 overflow-hidden">
                                {(["fr", "ar"] as const).map((l) => (
                                    <button
                                        key={l}
                                        type="button"
                                        onClick={() => setLang(l)}
                                        className={`px-3 py-1.5 text-xs font-black uppercase cursor-pointer ${
                                            lang === l ? "bg-slate-900 text-white" : "bg-white text-slate-500"
                                        }`}
                                    >
                                        {l === "ar" ? "العربية (AR)" : "FR"}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="flex-1 min-w-[140px]">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Solde cash loueur (MAD)
                            </label>
                            <input
                                type="number"
                                min="0"
                                step="10"
                                value={balanceMadInput}
                                onChange={(e) => setBalanceMadInput(e.target.value)}
                                className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-mono font-bold text-slate-900"
                            />
                        </div>
                    </div>

                    {/* Aperçu du message */}
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Aperçu du message ({hasRealEmail ? "Email + WhatsApp" : "WhatsApp"})
                        </div>
                        <pre
                            dir={lang === "ar" ? "rtl" : "ltr"}
                            className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed max-h-52 overflow-y-auto"
                        >
                            {previewMessage}
                        </pre>
                    </div>

                    {feedback && (
                        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                            {feedback}
                        </div>
                    )}
                </div>

                {/* Actions */}
                <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleCopy}
                            className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                            {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                            {copied ? "Copié" : "Copier"}
                        </button>
                        {waUrl && (
                            <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-10 px-3.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1.5"
                            >
                                WhatsApp <ExternalLink size={12} />
                            </a>
                        )}
                    </div>
                    <button
                        type="button"
                        disabled={sending || !selectedAgency}
                        onClick={() => handleSend(hasRealEmail ? "both" : "whatsapp")}
                        className="h-10 px-5 rounded-xl bg-[#C9572C] hover:bg-[#b04923] disabled:opacity-50 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                    >
                        <Send size={13} />
                        {sending
                            ? "Envoi..."
                            : hasRealEmail
                                ? "Attribuer & Envoyer (Email + WA)"
                                : "Attribuer & Envoyer (WA API)"}
                    </button>
                </div>
            </div>
        </div>
    );
}
