"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
    Building2,
    Plus,
    Phone,
    Mail,
    MapPin,
    Truck,
    ShieldCheck,
    Mountain,
    Edit3,
    Trash2,
    Save,
    X,
    MessageCircle,
    Search,
    RefreshCw,
    KeyRound,
    Wallet,
    Copy,
    Check,
} from "lucide-react";
import type { PartnerDeliveryFee, PartnerDefaultRate, PartnerProfile } from "@/lib/partner-store";
import type { PartnerLedgerRow } from "@/app/api/admin/partners/ledger/route";

const MOROCCO_HUBS = [
    { slug: "marrakech", label: "Marrakech (RAK)" },
    { slug: "agadir", label: "Agadir (AGA)" },
    { slug: "casablanca", label: "Casablanca (CMN)" },
    { slug: "rabat", label: "Rabat (RBA)" },
    { slug: "tanger", label: "Tanger (TNG)" },
    { slug: "fes", label: "Fès (FEZ)" },
    { slug: "nador", label: "Nador (NDR)" },
    { slug: "ouarzazate", label: "Ouarzazate (OZZ)" },
    { slug: "essaouira", label: "Essaouira (ESU)" },
    { slug: "oujda", label: "Oujda (OUD)" },
    { slug: "tetouan", label: "Tétouan (TTU)" },
];

const HUB_LABELS: Record<string, string> = Object.fromEntries(MOROCCO_HUBS.map((h) => [h.slug, h.label]));

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
    active: { label: "Actif", cls: "bg-emerald-100 text-emerald-800 border-emerald-200" },
    onboarding: { label: "Onboarding", cls: "bg-amber-100 text-amber-800 border-amber-200" },
    suspended: { label: "Suspendu", cls: "bg-rose-100 text-rose-800 border-rose-200" },
};

interface PartnerFormState {
    id?: string;
    name: string;
    citySlug: string;
    servedHubs: string[];
    managerName: string;
    whatsappPhone: string;
    backupPhone: string;
    email: string;
    preferredLang: "fr" | "ar";
    status: "active" | "onboarding" | "suspended";
    depositStandardMad: string;
    acceptsZeroDeposit: boolean;
    pisteAllowed: boolean;
    pisteNotes: string;
    bankDetails: string;
    internalNotes: string;
    deliveryFees: PartnerDeliveryFee[];
    defaultRates: PartnerDefaultRate[];
}

const EMPTY_FORM: PartnerFormState = {
    name: "",
    citySlug: "marrakech",
    servedHubs: ["marrakech"],
    managerName: "",
    whatsappPhone: "+212",
    backupPhone: "",
    email: "",
    preferredLang: "fr",
    status: "active",
    depositStandardMad: "7000",
    acceptsZeroDeposit: false,
    pisteAllowed: false,
    pisteNotes: "",
    bankDetails: "",
    internalNotes: "",
    deliveryFees: [],
    defaultRates: [
        { category: "Dacia Duster 4x4", dailyNetMad: 350 },
        { category: "Citadine (Clio / Sandero)", dailyNetMad: 220 },
    ],
};

function partnerToForm(p: PartnerProfile): PartnerFormState {
    return {
        id: p.id,
        name: p.name,
        citySlug: p.citySlug,
        servedHubs: p.servedHubs?.length ? p.servedHubs : [p.citySlug],
        managerName: p.managerName,
        whatsappPhone: p.whatsappPhone,
        backupPhone: p.backupPhone || "",
        email: p.email || "",
        preferredLang: p.preferredLang || "fr",
        status: p.status,
        depositStandardMad: p.depositStandardMad != null ? String(p.depositStandardMad) : "",
        acceptsZeroDeposit: p.acceptsZeroDeposit,
        pisteAllowed: p.pisteAllowed,
        pisteNotes: p.pisteNotes || "",
        bankDetails: p.bankDetails || "",
        internalNotes: p.internalNotes || "",
        deliveryFees: p.deliveryFees || [],
        defaultRates: p.defaultRates || [],
    };
}

export default function AdminPartnersPage() {
    const [partners, setPartners] = useState<PartnerProfile[]>([]);
    const [ledger, setLedger] = useState<PartnerLedgerRow[]>([]);
    const [isSuperAdmin, setIsSuperAdmin] = useState(true);
    const [activeTab, setActiveTab] = useState<"directory" | "ledger">("directory");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [cityFilter, setCityFilter] = useState("all");
    const [editing, setEditing] = useState<PartnerFormState | null>(null);
    const [saving, setSaving] = useState(false);
    const [portalCreds, setPortalCreds] = useState<{
        partnerName: string;
        loginUrl: string;
        identifier: string;
        password: string;
    } | null>(null);
    const [copiedCreds, setCopiedCreds] = useState(false);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const [res, meRes] = await Promise.all([
                fetch("/api/admin/partners", { cache: "no-store" }),
                fetch("/api/admin/me", { cache: "no-store" }),
            ]);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur chargement partenaires");
            setPartners(data.partners || []);
            let superFlag = false;
            if (meRes.ok) {
                const me = await meRes.json();
                superFlag = Boolean(me.isSuperAdmin);
                setIsSuperAdmin(superFlag);
            }
            if (superFlag) {
                const lRes = await fetch("/api/admin/partners/ledger", { cache: "no-store" });
                if (lRes.ok) {
                    const lData = await lRes.json();
                    setLedger(lData.ledger || []);
                }
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : "Erreur réseau");
        } finally {
            setLoading(false);
        }
    };

    const handleResetPortal = async (p: PartnerProfile) => {
        if (!confirm(`Générer un nouveau mot de passe portail (/vendor/login) pour "${p.name}" ?`)) return;
        setError(null);
        try {
            const res = await fetch(`/api/admin/partners/${encodeURIComponent(p.id)}/portal-access`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur génération accès");
            setPortalCreds({
                partnerName: p.name,
                loginUrl: data.credentials.loginUrl,
                identifier: data.credentials.identifier,
                password: data.credentials.password,
            });
            await load();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Erreur portail");
        }
    };

    useEffect(() => {
        load();
    }, []);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return partners.filter((p) => {
            if (cityFilter !== "all") {
                const matchesHome = p.citySlug === cityFilter;
                const matchesServed = p.servedHubs.includes(cityFilter);
                const matchesDelivery = p.deliveryFees.some((f) => f.citySlug === cityFilter);
                if (!matchesHome && !matchesServed && !matchesDelivery) return false;
            }
            if (!q) return true;
            return (
                p.name.toLowerCase().includes(q) ||
                p.managerName.toLowerCase().includes(q) ||
                p.citySlug.toLowerCase().includes(q) ||
                p.whatsappPhone.toLowerCase().includes(q) ||
                (p.email || "").toLowerCase().includes(q)
            );
        });
    }, [partners, search, cityFilter]);

    const handleSave = async () => {
        if (!editing) return;
        setSaving(true);
        setError(null);
        try {
            const payload = {
                name: editing.name,
                citySlug: editing.citySlug,
                servedHubs: Array.from(new Set([editing.citySlug, ...editing.servedHubs])),
                managerName: editing.managerName,
                whatsappPhone: editing.whatsappPhone,
                backupPhone: editing.backupPhone || null,
                email: editing.email || null,
                preferredLang: editing.preferredLang,
                status: editing.status,
                depositStandardMad: editing.depositStandardMad ? Number(editing.depositStandardMad) : null,
                acceptsZeroDeposit: editing.acceptsZeroDeposit,
                pisteAllowed: editing.pisteAllowed,
                pisteNotes: editing.pisteNotes,
                bankDetails: editing.bankDetails,
                internalNotes: editing.internalNotes,
                deliveryFees: editing.deliveryFees.filter((f) => f.citySlug),
                defaultRates: editing.defaultRates.filter((r) => r.category.trim()),
            };
            const url = editing.id ? `/api/admin/partners/${encodeURIComponent(editing.id)}` : "/api/admin/partners";
            const method = editing.id ? "PATCH" : "POST";
            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur sauvegarde");
            setEditing(null);
            await load();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Erreur sauvegarde");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (p: PartnerProfile) => {
        if (!confirm(`Supprimer le partenaire "${p.name}" de la base Supabase ?`)) return;
        try {
            const res = await fetch(`/api/admin/partners/${encodeURIComponent(p.id)}`, { method: "DELETE" });
            if (!res.ok) {
                const d = await res.json();
                throw new Error(d.error || "Suppression impossible");
            }
            await load();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Erreur suppression");
        }
    };

    return (
        <div className="space-y-6 max-w-7xl mx-auto">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                        <Building2 className="text-[#C9572C]" size={26} />
                        Partenaires & Matrice de Livraison
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Hub d&apos;origine, frais de livraison/retour par ville, tarifs NET de référence, caution et politique pistes.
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
                        onClick={() => setEditing({ ...EMPTY_FORM })}
                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#C9572C] text-white hover:bg-[#b24b24] shadow-xs"
                    >
                        <Plus size={16} /> Ajouter un loueur
                    </button>
                </div>
            </div>

            {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                    {error}
                </div>
            )}

            {portalCreds && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                        <div className="font-bold text-emerald-900">
                            🔑 Accès portail généré pour {portalCreds.partnerName} (persisté Supabase)
                        </div>
                        <div className="font-mono text-emerald-800">
                            URL : {portalCreds.loginUrl} · Identifiant : <strong>{portalCreds.identifier}</strong> · Mot de passe :{" "}
                            <strong>{portalCreds.password}</strong>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => {
                                const msg = `Accès Portail Loueur ZwinCar :\nURL : ${portalCreds.loginUrl}\nIdentifiant : ${portalCreds.identifier}\nMot de passe : ${portalCreds.password}`;
                                navigator.clipboard?.writeText(msg);
                                setCopiedCreds(true);
                                setTimeout(() => setCopiedCreds(false), 2000);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold"
                        >
                            {copiedCreds ? <Check size={13} /> : <Copy size={13} />} {copiedCreds ? "Copié !" : "Copier"}
                        </button>
                        <button onClick={() => setPortalCreds(null)} className="text-emerald-700 hover:underline">
                            Fermer
                        </button>
                    </div>
                </div>
            )}

            {isSuperAdmin && (
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setActiveTab("directory")}
                        className={`px-4 py-2 text-xs font-bold rounded-lg transition ${
                            activeTab === "directory"
                                ? "bg-slate-900 text-white"
                                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                    >
                        Annuaire & Livraisons ({partners.length})
                    </button>
                    <button
                        onClick={() => setActiveTab("ledger")}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition ${
                            activeTab === "ledger"
                                ? "bg-slate-900 text-white"
                                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                    >
                        <Wallet size={13} /> Soldes & Reversements ({ledger.length})
                    </button>
                </div>
            )}

            {activeTab === "ledger" && isSuperAdmin ? (
                <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                            <tr>
                                <th className="py-3 px-4">Partenaire</th>
                                <th className="py-3 px-4">Dossiers</th>
                                <th className="py-3 px-4">CA Client (€)</th>
                                <th className="py-3 px-4">Cash encaissé loueur (DH)</th>
                                <th className="py-3 px-4">Coût NET loueur (DH)</th>
                                <th className="py-3 px-4">Solde net (DH)</th>
                                <th className="py-3 px-4">Marge est. (€)</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {ledger.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-8 text-center text-slate-400">
                                        Aucun dossier confirmé attribué pour le moment.
                                    </td>
                                </tr>
                            ) : (
                                ledger.map((row) => (
                                    <tr key={row.partnerId} className="hover:bg-slate-50">
                                        <td className="py-3 px-4 font-bold text-slate-900">
                                            {row.partnerName}
                                            <div className="text-[10px] font-mono text-slate-400 font-normal">
                                                {row.refs.join(", ")}
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 font-semibold">{row.bookingsCount}</td>
                                        <td className="py-3 px-4 font-mono">{row.clientTotalEur} €</td>
                                        <td className="py-3 px-4 font-mono">{row.cashCollectedByPartnerMad} DH</td>
                                        <td className="py-3 px-4 font-mono">{row.partnerNetCostMad} DH</td>
                                        <td className="py-3 px-4 font-mono font-bold">
                                            <span className={row.netBalanceMad >= 0 ? "text-emerald-700" : "text-rose-700"}>
                                                {row.netBalanceMad >= 0 ? `+${row.netBalanceMad} DH (dû à ZwinCar)` : `${row.netBalanceMad} DH (dû au loueur)`}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 font-mono font-bold text-emerald-700">
                                            +{row.estimatedMarginEur} €
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            ) : (
                <>

            {/* Filtres */}
            <div className="flex flex-wrap items-center gap-3 bg-white p-4 rounded-xl border border-slate-200">
                <div className="relative flex-1 min-w-[220px]">
                    <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Rechercher un loueur, gérant, téléphone, email..."
                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#C9572C]/30"
                    />
                </div>
                <select
                    value={cityFilter}
                    onChange={(e) => setCityFilter(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700"
                >
                    <option value="all">Toutes les villes ({partners.length})</option>
                    {MOROCCO_HUBS.map((h) => (
                        <option key={h.slug} value={h.slug}>
                            {h.label}
                        </option>
                    ))}
                </select>
            </div>

            {/* Liste Partenaires */}
            {loading ? (
                <div className="text-center py-12 text-slate-500 text-sm">Chargement des partenaires...</div>
            ) : filtered.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500">
                    Aucun partenaire trouvé pour ce filtre.
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {filtered.map((p) => {
                        const badge = STATUS_BADGE[p.status] || STATUS_BADGE.onboarding;
                        const cleanDigits = p.whatsappPhone.replace(/\D/g, "");
                        return (
                            <div
                                key={p.id}
                                className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:shadow-sm transition"
                            >
                                <div className="space-y-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h2 className="text-base font-bold text-slate-900">{p.name}</h2>
                                                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                                                    {badge.label}
                                                </span>
                                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 uppercase">
                                                    {p.preferredLang === "ar" ? "Darija/AR" : "FR"}
                                                </span>
                                            </div>
                                            <div className="text-xs text-slate-500 mt-1 flex items-center gap-3 flex-wrap">
                                                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                                                    <MapPin size={13} className="text-[#C9572C]" />
                                                    Base : {HUB_LABELS[p.citySlug] || p.citySlug}
                                                </span>
                                                <span>Gérant : {p.managerName}</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            {isSuperAdmin && p.source === "supabase" && (
                                                <button
                                                    onClick={() => handleResetPortal(p)}
                                                    className={`p-2 rounded-lg transition ${
                                                        p.hasPortalAccess
                                                            ? "text-emerald-600 hover:bg-emerald-50"
                                                            : "text-amber-600 hover:bg-amber-50"
                                                    }`}
                                                    title={
                                                        p.hasPortalAccess
                                                            ? "Réinitialiser l'accès portail loueur (déjà actif)"
                                                            : "Créer l'accès portail loueur (/vendor/login)"
                                                    }
                                                >
                                                    <KeyRound size={15} />
                                                </button>
                                            )}
                                            <button
                                                onClick={() => setEditing(partnerToForm(p))}
                                                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                                title="Modifier"
                                            >
                                                <Edit3 size={15} />
                                            </button>
                                            {isSuperAdmin && p.source === "supabase" && (
                                                <button
                                                    onClick={() => handleDelete(p)}
                                                    className="p-2 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                                    title="Supprimer"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Contact direct */}
                                    <div className="flex flex-wrap items-center gap-3 text-xs">
                                        <a
                                            href={`https://wa.me/${cleanDigits}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-medium hover:bg-emerald-100"
                                        >
                                            <MessageCircle size={13} /> {p.whatsappPhone}
                                        </a>
                                        {p.email && (
                                            <a
                                                href={`mailto:${p.email}`}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium hover:bg-slate-200"
                                            >
                                                <Mail size={13} /> {p.email}
                                            </a>
                                        )}
                                        {p.backupPhone && (
                                            <span className="inline-flex items-center gap-1 text-slate-500">
                                                <Phone size={12} /> Secours : {p.backupPhone}
                                            </span>
                                        )}
                                    </div>

                                    {/* Politiques clés */}
                                    <div className="flex flex-wrap gap-2 text-xs">
                                        <span
                                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border ${
                                                p.acceptsZeroDeposit
                                                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                                    : "bg-slate-50 border-slate-200 text-slate-600"
                                            }`}
                                        >
                                            <ShieldCheck size={13} />
                                            {p.acceptsZeroDeposit
                                                ? "Accepte 0 € caution (ZwinCar)"
                                                : `Caution : ${p.depositStandardMad ? `${p.depositStandardMad} DH` : "à confirmer"}`}
                                        </span>
                                        <span
                                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border ${
                                                p.pisteAllowed
                                                    ? "bg-amber-50 border-amber-200 text-amber-900"
                                                    : "bg-slate-50 border-slate-200 text-slate-600"
                                            }`}
                                        >
                                            <Mountain size={13} />
                                            {p.pisteAllowed ? "Pistes autorisées" : "Asphalte uniquement"}
                                        </span>
                                    </div>

                                    {/* Tarifs NET de référence */}
                                    {p.defaultRates.length > 0 && (
                                        <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                                                Tarifs NET / jour (référence)
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                {p.defaultRates.map((r, idx) => (
                                                    <span
                                                        key={idx}
                                                        className="text-xs px-2 py-1 rounded bg-white border border-slate-200 text-slate-800"
                                                    >
                                                        {r.category} : <strong>{r.dailyNetMad} DH/j</strong>
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Matrice frais de livraison hors hub */}
                                    <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                                            <Truck size={12} /> Frais de livraison / retour hors {p.citySlug}
                                        </div>
                                        {p.deliveryFees.length === 0 ? (
                                            <div className="text-xs text-slate-400 italic">
                                                Aucun tarif inter-villes renseigné — cliquer sur ✏️ pour ajouter (ex: Rabat, Nador, Agadir).
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                                {p.deliveryFees.map((f, idx) => (
                                                    <div
                                                        key={idx}
                                                        className="text-xs bg-white px-2.5 py-1.5 rounded border border-slate-200 flex items-center justify-between"
                                                    >
                                                        <span className="font-semibold text-slate-800 capitalize">
                                                            {f.citySlug}
                                                        </span>
                                                        <span className="text-slate-600 font-mono">
                                                            {f.deliveryMad} + {f.returnMad} ={" "}
                                                            <strong className="text-[#C9572C]">{f.deliveryMad + f.returnMad} DH</strong>
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {(p.pisteNotes || p.internalNotes) && (
                                        <div className="text-xs text-slate-600 bg-amber-50/50 border border-amber-100 rounded-lg p-2.5 space-y-1">
                                            {p.pisteNotes && (
                                                <div>
                                                    <strong>Pistes/Assurance :</strong> {p.pisteNotes}
                                                </div>
                                            )}
                                            {p.internalNotes && (
                                                <div>
                                                    <strong>Notes Ops :</strong> {p.internalNotes}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
                </>
            )}

            {/* Modal Edition / Création */}
            {editing && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
                        <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
                            <h3 className="text-lg font-bold text-slate-900">
                                {editing.id ? `Modifier — ${editing.name}` : "Nouveau partenaire loueur"}
                            </h3>
                            <button onClick={() => setEditing(null)} className="p-1 text-slate-400 hover:text-slate-700">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-6 space-y-5 text-sm">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Nom de l&apos;agence *</label>
                                    <input
                                        value={editing.name}
                                        onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                                        placeholder="Ex: Imad Location Marrakech"
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Gérant / Contact *</label>
                                    <input
                                        value={editing.managerName}
                                        onChange={(e) => setEditing({ ...editing, managerName: e.target.value })}
                                        placeholder="Ex: Imad"
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Ville d&apos;origine (Hub) *</label>
                                    <select
                                        value={editing.citySlug}
                                        onChange={(e) => setEditing({ ...editing, citySlug: e.target.value })}
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                                    >
                                        {MOROCCO_HUBS.map((h) => (
                                            <option key={h.slug} value={h.slug}>
                                                {h.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Statut</label>
                                    <select
                                        value={editing.status}
                                        onChange={(e) =>
                                            setEditing({
                                                ...editing,
                                                status: e.target.value as "active" | "onboarding" | "suspended",
                                            })
                                        }
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                                    >
                                        <option value="active">Actif</option>
                                        <option value="onboarding">Onboarding</option>
                                        <option value="suspended">Suspendu</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">WhatsApp *</label>
                                    <input
                                        value={editing.whatsappPhone}
                                        onChange={(e) => setEditing({ ...editing, whatsappPhone: e.target.value })}
                                        placeholder="+2126..."
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
                                    <input
                                        value={editing.email}
                                        onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                                        placeholder="contact@agence.ma"
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Langue préférée</label>
                                    <select
                                        value={editing.preferredLang}
                                        onChange={(e) =>
                                            setEditing({ ...editing, preferredLang: e.target.value as "fr" | "ar" })
                                        }
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                                    >
                                        <option value="fr">Français</option>
                                        <option value="ar">Darija / Arabe</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Caution standard (DH)</label>
                                    <input
                                        type="number"
                                        value={editing.depositStandardMad}
                                        onChange={(e) => setEditing({ ...editing, depositStandardMad: e.target.value })}
                                        placeholder="7000"
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                    />
                                </div>
                            </div>

                            {/* Checkboxes politiques */}
                            <div className="flex flex-wrap gap-6 bg-slate-50 p-3 rounded-lg border border-slate-200">
                                <label className="inline-flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={editing.acceptsZeroDeposit}
                                        onChange={(e) => setEditing({ ...editing, acceptsZeroDeposit: e.target.checked })}
                                    />
                                    <span className="font-medium text-slate-800">Accepte 0 € caution client (garantie ZwinCar)</span>
                                </label>
                                <label className="inline-flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={editing.pisteAllowed}
                                        onChange={(e) => setEditing({ ...editing, pisteAllowed: e.target.checked })}
                                    />
                                    <span className="font-medium text-slate-800">Pistes carrossables autorisées</span>
                                </label>
                            </div>

                            {/* Matrice frais de livraison par ville */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                        Matrice Frais Livraison / Retour par ville (DH)
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setEditing({
                                                ...editing,
                                                deliveryFees: [
                                                    ...editing.deliveryFees,
                                                    { citySlug: "rabat", deliveryMad: 800, returnMad: 800 },
                                                ],
                                            })
                                        }
                                        className="text-xs font-semibold text-[#C9572C] hover:underline"
                                    >
                                        + Ajouter une ville
                                    </button>
                                </div>
                                {editing.deliveryFees.map((f, idx) => (
                                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                        <select
                                            value={f.citySlug}
                                            onChange={(e) => {
                                                const next = [...editing.deliveryFees];
                                                next[idx] = { ...f, citySlug: e.target.value };
                                                setEditing({ ...editing, deliveryFees: next });
                                            }}
                                            className="col-span-4 px-2 py-1.5 border border-slate-200 rounded-lg bg-white text-xs"
                                        >
                                            {MOROCCO_HUBS.map((h) => (
                                                <option key={h.slug} value={h.slug}>
                                                    {h.label}
                                                </option>
                                            ))}
                                        </select>
                                        <input
                                            type="number"
                                            value={f.deliveryMad}
                                            onChange={(e) => {
                                                const next = [...editing.deliveryFees];
                                                next[idx] = { ...f, deliveryMad: Number(e.target.value) || 0 };
                                                setEditing({ ...editing, deliveryFees: next });
                                            }}
                                            placeholder="Aller DH"
                                            className="col-span-3 px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                                        />
                                        <input
                                            type="number"
                                            value={f.returnMad}
                                            onChange={(e) => {
                                                const next = [...editing.deliveryFees];
                                                next[idx] = { ...f, returnMad: Number(e.target.value) || 0 };
                                                setEditing({ ...editing, deliveryFees: next });
                                            }}
                                            placeholder="Retour DH"
                                            className="col-span-3 px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                                        />
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setEditing({
                                                    ...editing,
                                                    deliveryFees: editing.deliveryFees.filter((_, i) => i !== idx),
                                                })
                                            }
                                            className="col-span-2 text-xs text-rose-600 hover:underline"
                                        >
                                            Retirer
                                        </button>
                                    </div>
                                ))}
                            </div>

                            {/* Tarifs NET journaliers */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                        Tarifs NET journaliers de référence (DH/jour)
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setEditing({
                                                ...editing,
                                                defaultRates: [...editing.defaultRates, { category: "", dailyNetMad: 350 }],
                                            })
                                        }
                                        className="text-xs font-semibold text-[#C9572C] hover:underline"
                                    >
                                        + Ajouter un modèle
                                    </button>
                                </div>
                                {editing.defaultRates.map((r, idx) => (
                                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                        <input
                                            value={r.category}
                                            onChange={(e) => {
                                                const next = [...editing.defaultRates];
                                                next[idx] = { ...r, category: e.target.value };
                                                setEditing({ ...editing, defaultRates: next });
                                            }}
                                            placeholder="Ex: Dacia Duster 4x4"
                                            className="col-span-7 px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                                        />
                                        <input
                                            type="number"
                                            value={r.dailyNetMad}
                                            onChange={(e) => {
                                                const next = [...editing.defaultRates];
                                                next[idx] = { ...r, dailyNetMad: Number(e.target.value) || 0 };
                                                setEditing({ ...editing, defaultRates: next });
                                            }}
                                            placeholder="DH/jour"
                                            className="col-span-3 px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                                        />
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setEditing({
                                                    ...editing,
                                                    defaultRates: editing.defaultRates.filter((_, i) => i !== idx),
                                                })
                                            }
                                            className="col-span-2 text-xs text-rose-600 hover:underline"
                                        >
                                            Retirer
                                        </button>
                                    </div>
                                ))}
                            </div>

                            {/* Notes */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Conditions pistes / pneus</label>
                                    <textarea
                                        rows={2}
                                        value={editing.pisteNotes}
                                        onChange={(e) => setEditing({ ...editing, pisteNotes: e.target.value })}
                                        placeholder="Ex: Pistes Agafay OK, pneus & jantes à la charge du conducteur"
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Notes internes Ops</label>
                                    <textarea
                                        rows={2}
                                        value={editing.internalNotes}
                                        onChange={(e) => setEditing({ ...editing, internalNotes: e.target.value })}
                                        placeholder="Ex: Très réactif, recommandé par Rachida..."
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="sticky bottom-0 bg-slate-50 border-t border-slate-200 px-6 py-3 flex justify-end gap-2">
                            <button
                                onClick={() => setEditing(null)}
                                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 bg-white text-slate-700"
                            >
                                Annuler
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={saving}
                                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#C9572C] text-white hover:bg-[#b24b24] disabled:opacity-50"
                            >
                                <Save size={15} /> {saving ? "Enregistrement..." : "Enregistrer"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
