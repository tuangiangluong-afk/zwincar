"use client";

import { useState } from "react";
import { X, Plus, Loader2 } from "lucide-react";
import { MOROCCAN_HUBS } from "@/lib/morocco-data";

interface AgencyOption {
    id: string;
    agencyName: string;
    cityHub: string;
    servedHubs?: string[];
    status: string;
}

export interface ManualBookingInitialValues {
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    pickupHub?: string;
    notes?: string;
}

export default function ManualBookingModal({
    agencies,
    initialValues,
    onClose,
    onCreated,
}: {
    agencies: AgencyOption[];
    initialValues?: ManualBookingInitialValues;
    onClose: () => void;
    onCreated: (msg: string) => void;
}) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const initialHub = (initialValues?.pickupHub || "marrakech").toLowerCase();
    const [form, setForm] = useState({
        ref: "",
        clientName: initialValues?.clientName || "",
        clientEmail: initialValues?.clientEmail || "",
        clientPhone: initialValues?.clientPhone || "",
        flightNumber: "",
        vehicleName: "",
        transmission: "Manuelle",
        pickupHub: initialHub,
        returnHub: initialHub,
        pickupDate: "",
        pickupTime: "10:00",
        returnDate: "",
        returnTime: "10:00",
        totalEur: "",
        paidEur: "",
        balanceMad: "",
        depositEur: "0",
        locale: "fr",
        assignedVendorId: "",
        stripeSessionId: "",
        notes: initialValues?.notes || "",
    });

    const set = (k: keyof typeof form, v: string) =>
        setForm((prev) => ({ ...prev, [k]: v }));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSaving(true);
        try {
            const res = await fetch("/api/admin/bookings/manual", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...form,
                    totalEur: Number(form.totalEur || form.paidEur || 0),
                    paidEur: Number(form.paidEur || 0),
                    balanceMad: form.balanceMad === "" ? undefined : Number(form.balanceMad),
                    depositEur: Number(form.depositEur || 0),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(data.error || "Erreur lors de la création");
                return;
            }
            onCreated(`Résa manuelle ${data.ref} créée et confirmée dans Supabase !`);
            onClose();
        } catch {
            setError("Erreur réseau");
        } finally {
            setSaving(false);
        }
    };

    const inputCls =
        "w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C9572C]/30 focus:border-[#C9572C]";
    const labelCls = "block text-[11px] font-bold text-slate-600 mb-1";

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 sticky top-0 bg-white">
                    <div>
                        <h2 className="text-base font-black text-slate-900">
                            + Résa Stripe manuelle
                        </h2>
                        <p className="text-[11px] text-slate-500">
                            Enregistre directement en base (`confirmed`) pour les crons J-1 &amp; Trustpilot J+1.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                    >
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-5 space-y-4">
                    {error && (
                        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 font-semibold">
                            {error}
                        </div>
                    )}

                    <div className="grid sm:grid-cols-3 gap-3">
                        <div>
                            <label className={labelCls}>Réf (optionnel)</label>
                            <input
                                className={inputCls}
                                placeholder="auto ZW-XXXXX"
                                value={form.ref}
                                onChange={(e) => set("ref", e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Langue client</label>
                            <select
                                className={inputCls}
                                value={form.locale}
                                onChange={(e) => set("locale", e.target.value)}
                            >
                                <option value="fr">Français</option>
                                <option value="en">English</option>
                                <option value="es">Español</option>
                                <option value="nl">Nederlands</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Session Stripe ID</label>
                            <input
                                className={inputCls}
                                placeholder="cs_live_..."
                                value={form.stripeSessionId}
                                onChange={(e) => set("stripeSessionId", e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Nom client *</label>
                            <input
                                required
                                className={inputCls}
                                value={form.clientName}
                                onChange={(e) => set("clientName", e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Email client *</label>
                            <input
                                required
                                type="email"
                                className={inputCls}
                                value={form.clientEmail}
                                onChange={(e) => set("clientEmail", e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Téléphone / WhatsApp</label>
                            <input
                                className={inputCls}
                                placeholder="+33..."
                                value={form.clientPhone}
                                onChange={(e) => set("clientPhone", e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>N° de vol</label>
                            <input
                                className={inputCls}
                                placeholder="FR4460"
                                value={form.flightNumber}
                                onChange={(e) => set("flightNumber", e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                            <label className={labelCls}>Véhicule *</label>
                            <input
                                required
                                className={inputCls}
                                placeholder="Dacia Duster 4x4"
                                value={form.vehicleName}
                                onChange={(e) => set("vehicleName", e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Boîte</label>
                            <select
                                className={inputCls}
                                value={form.transmission}
                                onChange={(e) => set("transmission", e.target.value)}
                            >
                                <option value="Manuelle">Manuelle</option>
                                <option value="Automatique">Automatique</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Hub départ</label>
                            <select
                                className={inputCls}
                                value={form.pickupHub}
                                onChange={(e) => set("pickupHub", e.target.value)}
                            >
                                {MOROCCAN_HUBS.map((h) => (
                                    <option key={h.slug} value={h.slug}>
                                        {h.name} ({h.airportCode})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={labelCls}>Hub retour</label>
                            <select
                                className={inputCls}
                                value={form.returnHub}
                                onChange={(e) => set("returnHub", e.target.value)}
                            >
                                {MOROCCAN_HUBS.map((h) => (
                                    <option key={h.slug} value={h.slug}>
                                        {h.name} ({h.airportCode})
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="grid sm:grid-cols-4 gap-3">
                        <div>
                            <label className={labelCls}>Date départ *</label>
                            <input
                                required
                                type="date"
                                className={inputCls}
                                value={form.pickupDate}
                                onChange={(e) => set("pickupDate", e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Heure</label>
                            <input
                                type="time"
                                className={inputCls}
                                value={form.pickupTime}
                                onChange={(e) => set("pickupTime", e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Date retour *</label>
                            <input
                                required
                                type="date"
                                className={inputCls}
                                value={form.returnDate}
                                onChange={(e) => set("returnDate", e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Heure</label>
                            <input
                                type="time"
                                className={inputCls}
                                value={form.returnTime}
                                onChange={(e) => set("returnTime", e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="grid sm:grid-cols-4 gap-3">
                        <div>
                            <label className={labelCls}>Total (€) *</label>
                            <input
                                required
                                type="number"
                                className={inputCls}
                                placeholder="903"
                                value={form.totalEur}
                                onChange={(e) => set("totalEur", e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Payé Stripe (€) *</label>
                            <input
                                required
                                type="number"
                                className={inputCls}
                                placeholder="903"
                                value={form.paidEur}
                                onChange={(e) => set("paidEur", e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Solde cash (MAD)</label>
                            <input
                                type="number"
                                className={inputCls}
                                placeholder="auto"
                                value={form.balanceMad}
                                onChange={(e) => set("balanceMad", e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Caution (€)</label>
                            <input
                                type="number"
                                className={inputCls}
                                placeholder="0"
                                value={form.depositEur}
                                onChange={(e) => set("depositEur", e.target.value)}
                            />
                        </div>
                    </div>

                    <div>
                        <label className={labelCls}>Partenaire assigné (optionnel)</label>
                        <select
                            className={inputCls}
                            value={form.assignedVendorId}
                            onChange={(e) => set("assignedVendorId", e.target.value)}
                        >
                            <option value="">— Non attribué —</option>
                            {agencies
                                .filter((a) => a.status !== "suspended")
                                .map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.agencyName} ({a.cityHub})
                                    </option>
                                ))}
                        </select>
                    </div>

                    <div>
                        <label className={labelCls}>Notes internes (bilan partenaire, vols retour, exclusions...)</label>
                        <textarea
                            rows={2}
                            className={inputCls}
                            placeholder="Ex: Crédit Imad 5 900 DH, caution 636 € Stripe..."
                            value={form.notes}
                            onChange={(e) => set("notes", e.target.value)}
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                        >
                            Annuler
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C9572C] hover:bg-[#B24922] text-white text-xs font-bold disabled:opacity-60"
                        >
                            {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            Créer la réservation
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
