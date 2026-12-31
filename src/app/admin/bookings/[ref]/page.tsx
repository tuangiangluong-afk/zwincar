"use client";

import React, { useEffect, useState, useMemo, use } from "react";
import Link from "next/link";
import {
    ArrowLeft,
    Save,
    CreditCard,
    Paperclip,
    Upload,
    Trash2,
    ExternalLink,
    Building2,
    Plane,
    User,
    Calendar,
    CheckSquare,
    MessageCircle,
    Plus,
    Send,
    Eye,
    EyeOff,
    RefreshCw,
    Copy,
    Check,
} from "lucide-react";
import type {
    BookingAttachment,
    BookingPartnerQuote,
    BookingRecord,
    BookingStatus,
} from "@/lib/booking-engine";
import { getDeliveryFeeForCity, type PartnerProfile } from "@/lib/partner-store";

const STATUS_OPTIONS: Array<{ value: BookingStatus; label: string }> = [
    { value: "awaiting_payment", label: "Paiement en attente" },
    { value: "confirmed", label: "Confirmé" },
    { value: "checked_in", label: "En cours (Check-in)" },
    { value: "checked_out", label: "Restitué (Check-out)" },
    { value: "completed", label: "Clôturé" },
    { value: "cancelled", label: "Annulé" },
    { value: "no_show", label: "Absent (No-show)" },
    { value: "expired", label: "Expiré" },
];

const ATTACHMENT_CATEGORIES: Array<{ value: BookingAttachment["category"]; label: string }> = [
    { value: "license", label: "Permis de conduire" },
    { value: "passport", label: "Passeport / CIN" },
    { value: "flight", label: "Capture Vol / Billet" },
    { value: "contract", label: "Contrat signé" },
    { value: "inspection", label: "Photos état des lieux" },
    { value: "voucher", label: "Voucher PDF" },
    { value: "other", label: "Autre document" },
];

const CAT_LABEL: Record<string, string> = Object.fromEntries(
    ATTACHMENT_CATEGORIES.map((c) => [c.value, c.label])
);

export default function AdminBookingDetailPage({
    params,
}: {
    params: Promise<{ ref: string }>;
}) {
    const { ref } = use(params);
    const [booking, setBooking] = useState<BookingRecord | null>(null);
    const [partners, setPartners] = useState<PartnerProfile[]>([]);
    const [isSuperAdmin, setIsSuperAdmin] = useState(true);
    const [copiedTpl, setCopiedTpl] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

    // Editable fields
    const [status, setStatus] = useState<BookingStatus>("confirmed");
    const [fullName, setFullName] = useState("");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [flightNumber, setFlightNumber] = useState("");
    const [clientNotes, setClientNotes] = useState("");

    const [vehicleName, setVehicleName] = useState("");
    const [pickupHub, setPickupHub] = useState("");
    const [pickupDate, setPickupDate] = useState("");
    const [pickupTime, setPickupTime] = useState("");
    const [returnDate, setReturnDate] = useState("");
    const [returnTime, setReturnTime] = useState("");
    const [meetingPoint, setMeetingPoint] = useState("");

    const [totalEur, setTotalEur] = useState(0);
    const [paidEur, setPaidEur] = useState(0);
    const [balanceMad, setBalanceMad] = useState(0);
    const [hasZeroDeposit, setHasZeroDeposit] = useState(true);
    const [depositEur, setDepositEur] = useState(0);

    const [selectedPartnerId, setSelectedPartnerId] = useState("");
    const [partnerNetMad, setPartnerNetMad] = useState("");
    const [partnerBalanceMad, setPartnerBalanceMad] = useState("");
    const [pisteAllowed, setPisteAllowed] = useState(false);

    const [internalNotes, setInternalNotes] = useState("");
    const [checklist, setChecklist] = useState({
        stripePaid: false,
        licenseReceived: false,
        flightConfirmed: false,
        vendorConfirmed: false,
        depositTermsValidated: false,
    });
    const [quotes, setQuotes] = useState<BookingPartnerQuote[]>([]);
    const [newQuoteAgency, setNewQuoteAgency] = useState("");
    const [newQuoteNetMad, setNewQuoteNetMad] = useState("");
    const [newQuoteDepositMad, setNewQuoteDepositMad] = useState("");
    const [newQuoteNotes, setNewQuoteNotes] = useState("");

    // Attachments upload
    const [uploadCategory, setUploadCategory] = useState<BookingAttachment["category"]>("license");
    const [uploadVisible, setUploadVisible] = useState(true);
    const [uploadLabel, setUploadLabel] = useState("");
    const [uploading, setUploading] = useState(false);

    // Stripe link
    const [stripeAmountEur, setStripeAmountEur] = useState("");
    const [stripeSendEmail, setStripeSendEmail] = useState(true);
    const [stripeSendWa, setStripeSendWa] = useState(true);
    const [stripeGenerating, setStripeGenerating] = useState(false);
    const [lastStripeUrl, setLastStripeUrl] = useState<string | null>(null);

    const hydrate = (b: BookingRecord) => {
        setBooking(b);
        setStatus(b.status);
        setFullName(b.client.fullName || "");
        setPhone(b.client.phone || "");
        setEmail(b.client.email || "");
        setFlightNumber(b.client.flightNumber || "");
        setClientNotes(b.client.notes || "");

        setVehicleName(b.rental.vehicleName || "");
        setPickupHub(b.rental.pickupHub || "");
        setPickupDate(b.rental.pickupDate || "");
        setPickupTime(b.rental.pickupTime || "11:00");
        setReturnDate(b.rental.returnDate || "");
        setReturnTime(b.rental.returnTime || "11:00");
        setMeetingPoint(b.rental.meetingPointDetail || "");

        setTotalEur(b.quote.totalEur || 0);
        setPaidEur(b.paidEur || 0);
        setBalanceMad(b.quote.balanceMad || 0);
        setHasZeroDeposit(Boolean(b.quote.hasZeroDeposit));
        setDepositEur(b.quote.depositEur || 0);

        setSelectedPartnerId(b.assignedVendor?.id || "");
        setPartnerNetMad(
            b.assignedVendor?.netCostMad != null
                ? String(b.assignedVendor.netCostMad)
                : b.assignedVendor?.balanceMad != null
                  ? String(b.assignedVendor.balanceMad)
                  : ""
        );
        setPartnerBalanceMad(
            b.assignedVendor?.balanceMad != null ? String(b.assignedVendor.balanceMad) : String(b.quote.balanceMad || "")
        );
        setPisteAllowed(Boolean(b.assignedVendor?.pisteAllowed));

        setInternalNotes(b.internalNotes || "");
        setChecklist({
            stripePaid: Boolean(b.opsChecklist?.stripePaid || b.paidEur > 0),
            licenseReceived: Boolean(b.opsChecklist?.licenseReceived || b.kyc?.licenseFile),
            flightConfirmed: Boolean(b.opsChecklist?.flightConfirmed || b.client.flightNumber),
            vendorConfirmed: Boolean(b.opsChecklist?.vendorConfirmed || b.assignedVendor),
            depositTermsValidated: Boolean(b.opsChecklist?.depositTermsValidated),
        });
        setQuotes(b.partnerQuotes || []);
        setStripeAmountEur(String(b.quote.acompteEur || Math.round((b.quote.totalEur || 0) * 0.2)));
    };

    const load = async () => {
        setLoading(true);
        try {
            const res = await fetch(`/api/admin/bookings/${encodeURIComponent(ref)}`, { cache: "no-store" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Dossier introuvable");
            hydrate(data.booking);
            setPartners(data.partners || []);
            if (typeof data.isSuperAdmin === "boolean") setIsSuperAdmin(data.isSuperAdmin);
        } catch (e) {
            setToast({ kind: "err", text: e instanceof Error ? e.message : "Erreur chargement" });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ref]);

    const selectedPartner = useMemo(
        () => partners.find((p) => p.id === selectedPartnerId) || null,
        [partners, selectedPartnerId]
    );

    const deliveryEstimate = useMemo(() => {
        if (!selectedPartner || !pickupHub) return null;
        return getDeliveryFeeForCity(selectedPartner, pickupHub);
    }, [selectedPartner, pickupHub]);

    const marginStats = useMemo(() => {
        const netMad = Number(partnerNetMad) || 0;
        const netEur = netMad > 0 ? Math.round(netMad / 11) : 0;
        const marginEur = netMad > 0 ? totalEur - netEur : null;
        const marginPct = marginEur !== null && totalEur > 0 ? Math.round((marginEur / totalEur) * 100) : null;
        return { netMad, netEur, marginEur, marginPct };
    }, [totalEur, partnerNetMad]);

    const handleSave = async (customAudit?: string) => {
        if (!booking) return;
        setSaving(true);
        setToast(null);
        try {
            const partner = partners.find((p) => p.id === selectedPartnerId);
            const assignedVendorPayload = selectedPartnerId
                ? {
                      id: partner?.id || booking.assignedVendor?.id || selectedPartnerId,
                      name: partner?.name || booking.assignedVendor?.name || "Partenaire",
                      phone: partner?.whatsappPhone || booking.assignedVendor?.phone || "",
                      email: partner?.email || booking.assignedVendor?.email,
                      lang: partner?.preferredLang || booking.assignedVendor?.lang || "fr",
                      balanceMad: Number(partnerBalanceMad) || balanceMad,
                      netCostMad: Number(partnerNetMad) || undefined,
                      pisteAllowed,
                  }
                : null;

            const res = await fetch(`/api/admin/bookings/${encodeURIComponent(booking.ref)}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    status,
                    client: { fullName, phone, email, flightNumber, notes: clientNotes },
                    rental: {
                        vehicleName,
                        pickupHub,
                        pickupDate,
                        pickupTime,
                        returnDate,
                        returnTime,
                        meetingPointDetail: meetingPoint,
                    },
                    quote: {
                        totalEur: Number(totalEur) || 0,
                        balanceMad: Number(balanceMad) || 0,
                        balanceEur: Math.round((Number(balanceMad) || 0) / 11),
                        hasZeroDeposit,
                        depositEur: hasZeroDeposit ? 0 : Number(depositEur) || 300,
                    },
                    paidEur: Number(paidEur) || 0,
                    assignedVendor: assignedVendorPayload,
                    partnerQuotes: quotes,
                    opsChecklist: checklist,
                    internalNotes,
                    auditNote: customAudit,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur sauvegarde");
            hydrate(data.booking);
            setToast({ kind: "ok", text: "Dossier enregistré et synchronisé !" });
        } catch (e) {
            setToast({ kind: "err", text: e instanceof Error ? e.message : "Erreur sauvegarde" });
        } finally {
            setSaving(false);
        }
    };

    const handleNotifyVendor = async () => {
        if (!booking || !selectedPartnerId) {
            setToast({ kind: "err", text: "Sélectionne d'abord un loueur partenaire." });
            return;
        }
        await handleSave("Attribution partenaire avant notification");
        try {
            const res = await fetch(`/api/admin/bookings/${encodeURIComponent(booking.ref)}/notify-vendor`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    agencyId: selectedPartnerId,
                    channel: "both",
                    customBalanceMad: Number(partnerBalanceMad) || balanceMad,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur notification");
            setToast({
                kind: "ok",
                text: `Loueur notifié ! (WhatsApp: ${data.whatsappSent ? "OK" : "non"} · Email: ${data.emailSent ? "OK" : "non"})`,
            });
            await load();
        } catch (e) {
            setToast({ kind: "err", text: e instanceof Error ? e.message : "Erreur notification" });
        }
    };

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !booking) return;
        setUploading(true);
        setToast(null);
        try {
            const fd = new FormData();
            fd.append("file", file);
            fd.append("category", uploadCategory);
            fd.append("visibleToVendor", String(uploadVisible));
            if (uploadLabel.trim()) fd.append("label", uploadLabel.trim());

            const res = await fetch(`/api/admin/bookings/${encodeURIComponent(booking.ref)}/attachments`, {
                method: "POST",
                body: fd,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Upload impossible");
            hydrate(data.booking);
            setUploadLabel("");
            setToast({ kind: "ok", text: `Document "${data.attachment.name}" ajouté !` });
        } catch (err) {
            setToast({ kind: "err", text: err instanceof Error ? err.message : "Erreur upload" });
        } finally {
            setUploading(false);
            e.target.value = "";
        }
    };

    const handleDeleteAttachment = async (attId: string) => {
        if (!booking || !confirm("Supprimer cette pièce jointe ?")) return;
        try {
            const res = await fetch(
                `/api/admin/bookings/${encodeURIComponent(booking.ref)}/attachments?attachmentId=${encodeURIComponent(attId)}`,
                { method: "DELETE" }
            );
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Suppression impossible");
            hydrate(data.booking);
            setToast({ kind: "ok", text: "Pièce jointe supprimée." });
        } catch (err) {
            setToast({ kind: "err", text: err instanceof Error ? err.message : "Erreur suppression" });
        }
    };

    const handleGenerateStripe = async () => {
        if (!booking) return;
        setStripeGenerating(true);
        setToast(null);
        try {
            const res = await fetch(`/api/admin/bookings/${encodeURIComponent(booking.ref)}/stripe-link`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    amountEur: Number(stripeAmountEur) || undefined,
                    sendEmail: stripeSendEmail,
                    sendWhatsApp: stripeSendWa,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur Stripe");
            setLastStripeUrl(data.url);
            hydrate(data.booking);
            setToast({
                kind: "ok",
                text: `Lien Stripe ${data.amountEur} € créé ! (Email: ${data.emailSent ? "OK" : "non"} · WhatsApp: ${data.whatsappSent ? "OK" : "non"})`,
            });
        } catch (err) {
            setToast({ kind: "err", text: err instanceof Error ? err.message : "Erreur Stripe" });
        } finally {
            setStripeGenerating(false);
        }
    };

    const handleAddQuote = () => {
        if (!newQuoteAgency.trim() || !newQuoteNetMad) return;
        const q: BookingPartnerQuote = {
            id: `qt_${Date.now()}`,
            agencyName: newQuoteAgency.trim(),
            totalNetMad: Number(newQuoteNetMad) || 0,
            depositMad: newQuoteDepositMad ? Number(newQuoteDepositMad) : undefined,
            notes: newQuoteNotes.trim() || undefined,
            quotedAt: new Date().toISOString(),
        };
        setQuotes([...quotes, q]);
        setNewQuoteAgency("");
        setNewQuoteNetMad("");
        setNewQuoteDepositMad("");
        setNewQuoteNotes("");
    };

    if (loading) {
        return <div className="p-10 text-center text-slate-500 text-sm">Chargement du dossier {ref}...</div>;
    }
    if (!booking) {
        return (
            <div className="p-10 text-center space-y-3">
                <p className="text-rose-600 font-semibold">Dossier {ref} introuvable.</p>
                <Link href="/admin" className="text-sm text-[#C9572C] underline">
                    ← Retour au Dashboard
                </Link>
            </div>
        );
    }

    const cleanClientPhone = phone.replace(/\D/g, "");

    return (
        <div className="max-w-7xl mx-auto space-y-5 pb-12">
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 sticky top-0 z-20 shadow-xs">
                <div className="flex items-center gap-3">
                    <Link
                        href="/admin"
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        title="Retour"
                    >
                        <ArrowLeft size={16} />
                    </Link>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-lg font-bold text-slate-900 font-mono">{booking.ref}</h1>
                            <select
                                value={status}
                                onChange={(e) => setStatus(e.target.value as BookingStatus)}
                                className="text-xs font-semibold px-2.5 py-1 rounded-full border border-slate-300 bg-slate-50 text-slate-800"
                            >
                                {STATUS_OPTIONS.map((o) => (
                                    <option key={o.value} value={o.value}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <p className="text-xs text-slate-500">
                            {fullName} · {vehicleName} · {booking.rental.days} j
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {cleanClientPhone && (
                        <Link
                            href={`/admin/whatsapp?phone=${cleanClientPhone}`}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                        >
                            <MessageCircle size={14} /> WhatsApp client
                        </Link>
                    )}
                    <button
                        onClick={load}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        title="Recharger"
                    >
                        <RefreshCw size={15} />
                    </button>
                    <button
                        onClick={() => handleSave()}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#C9572C] text-white hover:bg-[#b24b24] disabled:opacity-50"
                    >
                        <Save size={14} /> {saving ? "Enregistrement..." : "Enregistrer le dossier"}
                    </button>
                </div>
            </div>

            {toast && (
                <div
                    className={`p-3 rounded-lg text-sm font-medium border ${
                        toast.kind === "ok"
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                            : "bg-rose-50 border-rose-200 text-rose-700"
                    }`}
                >
                    {toast.text}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Colonne principale (2/3) */}
                <div className="lg:col-span-2 space-y-5">
                    {/* Client & Vol */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <User size={16} className="text-[#C9572C]" /> Client & Informations de Vol
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Nom complet</label>
                                <input
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Téléphone / WhatsApp</label>
                                <input
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Email</label>
                                <input
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center gap-1">
                                    <Plane size={12} /> N° de Vol (aller / retour)
                                </label>
                                <input
                                    value={flightNumber}
                                    onChange={(e) => setFlightNumber(e.target.value)}
                                    placeholder="Ex: LO164, I21853..."
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-semibold text-slate-500 mb-1">
                                    Notes dossier (visible loueur — ex: pistes Agafay OK, pneus exclus)
                                </label>
                                <textarea
                                    rows={2}
                                    value={clientNotes}
                                    onChange={(e) => setClientNotes(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                                />
                            </div>
                        </div>
                    </section>

                    {/* Trajet & Véhicule */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Calendar size={16} className="text-[#C9572C]" /> Trajet, Dates & Véhicule
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Véhicule</label>
                                <input
                                    value={vehicleName}
                                    onChange={(e) => setVehicleName(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Ville / Hub</label>
                                <input
                                    value={pickupHub}
                                    onChange={(e) => setPickupHub(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Prise en charge (Date / Heure)</label>
                                <div className="flex gap-2">
                                    <input
                                        type="date"
                                        value={pickupDate}
                                        onChange={(e) => setPickupDate(e.target.value)}
                                        className="flex-1 px-2.5 py-2 border border-slate-200 rounded-lg"
                                    />
                                    <input
                                        type="time"
                                        value={pickupTime}
                                        onChange={(e) => setPickupTime(e.target.value)}
                                        className="w-28 px-2.5 py-2 border border-slate-200 rounded-lg"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Restitution (Date / Heure)</label>
                                <div className="flex gap-2">
                                    <input
                                        type="date"
                                        value={returnDate}
                                        onChange={(e) => setReturnDate(e.target.value)}
                                        className="flex-1 px-2.5 py-2 border border-slate-200 rounded-lg"
                                    />
                                    <input
                                        type="time"
                                        value={returnTime}
                                        onChange={(e) => setReturnTime(e.target.value)}
                                        className="w-28 px-2.5 py-2 border border-slate-200 rounded-lg"
                                    />
                                </div>
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-semibold text-slate-500 mb-1">
                                    Point de rendez-vous exact (Aéroport / Riad)
                                </label>
                                <input
                                    value={meetingPoint}
                                    onChange={(e) => setMeetingPoint(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                                />
                            </div>
                        </div>
                    </section>

                    {/* Finance & Marge temps réel */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <CreditCard size={16} className="text-[#C9572C]" /> Finance{isSuperAdmin ? ", Marge & Lien Stripe" : ""}
                            </h2>
                            {isSuperAdmin && marginStats.marginEur !== null && (
                                <span
                                    className={`text-xs font-bold px-3 py-1 rounded-full ${
                                        marginStats.marginEur >= 0
                                            ? "bg-emerald-100 text-emerald-800"
                                            : "bg-rose-100 text-rose-800"
                                    }`}
                                >
                                    Marge : {marginStats.marginEur >= 0 ? "+" : ""}
                                    {marginStats.marginEur} € ({marginStats.marginPct}%)
                                </span>
                            )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Total Client (€)</label>
                                <input
                                    type="number"
                                    value={totalEur}
                                    onChange={(e) => setTotalEur(Number(e.target.value) || 0)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Payé Stripe (€)</label>
                                <input
                                    type="number"
                                    value={paidEur}
                                    onChange={(e) => setPaidEur(Number(e.target.value) || 0)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-emerald-700 font-bold"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Solde Client (MAD)</label>
                                <input
                                    type="number"
                                    value={balanceMad}
                                    onChange={(e) => setBalanceMad(Number(e.target.value) || 0)}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                />
                            </div>
                            {isSuperAdmin && (
                                <div>
                                    <label className="block text-xs font-semibold text-slate-500 mb-1">Coût NET Loueur (MAD)</label>
                                    <input
                                        type="number"
                                        value={partnerNetMad}
                                        onChange={(e) => setPartnerNetMad(e.target.value)}
                                        placeholder="Ex: 1600"
                                        className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-lg font-bold"
                                    />
                                </div>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                            <label className="inline-flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={hasZeroDeposit}
                                    onChange={(e) => setHasZeroDeposit(e.target.checked)}
                                />
                                <span className="font-semibold text-slate-700">Pack Sérénité (0 € caution & Franchise Zéro)</span>
                            </label>
                            {!hasZeroDeposit && (
                                <div className="flex items-center gap-2">
                                    <span>Caution (€) :</span>
                                    <input
                                        type="number"
                                        value={depositEur}
                                        onChange={(e) => setDepositEur(Number(e.target.value) || 0)}
                                        className="w-20 px-2 py-1 border border-slate-200 rounded"
                                    />
                                </div>
                            )}
                        </div>

                        {/* Générateur lien Stripe (Super Admin uniquement) */}
                        {isSuperAdmin && (
                        <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                Générer & envoyer un lien d&apos;acompte Stripe LIVE
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                                <input
                                    type="number"
                                    value={stripeAmountEur}
                                    onChange={(e) => setStripeAmountEur(e.target.value)}
                                    className="w-24 px-3 py-1.5 text-sm font-bold border border-slate-300 rounded-lg bg-white"
                                    placeholder="€"
                                />
                                <label className="inline-flex items-center gap-1.5 text-xs">
                                    <input
                                        type="checkbox"
                                        checked={stripeSendEmail}
                                        onChange={(e) => setStripeSendEmail(e.target.checked)}
                                    />
                                    Envoyer Email
                                </label>
                                <label className="inline-flex items-center gap-1.5 text-xs">
                                    <input
                                        type="checkbox"
                                        checked={stripeSendWa}
                                        onChange={(e) => setStripeSendWa(e.target.checked)}
                                    />
                                    Envoyer WhatsApp
                                </label>
                                <button
                                    type="button"
                                    onClick={handleGenerateStripe}
                                    disabled={stripeGenerating}
                                    className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
                                >
                                    <Send size={13} /> {stripeGenerating ? "Création..." : "Créer & Envoyer Stripe"}
                                </button>
                            </div>
                            {lastStripeUrl && (
                                <div className="text-xs bg-white p-2 rounded border border-emerald-200 flex items-center justify-between gap-2">
                                    <span className="truncate font-mono text-emerald-800">{lastStripeUrl}</span>
                                    <a
                                        href={lastStripeUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-[#C9572C] font-semibold shrink-0 inline-flex items-center gap-1"
                                    >
                                        Ouvrir <ExternalLink size={12} />
                                    </a>
                                </div>
                            )}
                        </div>
                        )}
                    </section>

                    {/* Pièces jointes (Permis, Vol, Contrat, Photos) */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Paperclip size={16} className="text-[#C9572C]" /> Pièces Jointes (Permis, Vols, Contrats, Photos)
                        </h2>

                        <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                            <select
                                value={uploadCategory}
                                onChange={(e) => setUploadCategory(e.target.value as BookingAttachment["category"])}
                                className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                            >
                                {ATTACHMENT_CATEGORIES.map((c) => (
                                    <option key={c.value} value={c.value}>
                                        {c.label}
                                    </option>
                                ))}
                            </select>
                            <input
                                value={uploadLabel}
                                onChange={(e) => setUploadLabel(e.target.value)}
                                placeholder="Libellé optionnel (ex: Permis recto)"
                                className="flex-1 min-w-[160px] px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                            />
                            <label className="inline-flex items-center gap-1.5 px-2">
                                <input
                                    type="checkbox"
                                    checked={uploadVisible}
                                    onChange={(e) => setUploadVisible(e.target.checked)}
                                />
                                Visible loueur
                            </label>
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C9572C] text-white font-semibold cursor-pointer hover:bg-[#b24b24]">
                                <Upload size={13} />
                                {uploading ? "Upload..." : "Ajouter fichier"}
                                <input type="file" onChange={handleUpload} disabled={uploading} className="hidden" />
                            </label>
                        </div>

                        {(booking.attachments || []).length === 0 ? (
                            <p className="text-xs text-slate-400 italic">
                                Aucune pièce jointe pour le moment (permis, capture vol, contrat...).
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {(booking.attachments || []).map((att) => (
                                    <div
                                        key={att.id}
                                        className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-white text-xs"
                                    >
                                        <div className="min-w-0">
                                            <div className="font-semibold text-slate-800 truncate">{att.name}</div>
                                            <div className="text-slate-500 flex items-center gap-2 mt-0.5">
                                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                                    {CAT_LABEL[att.category] || att.category}
                                                </span>
                                                <span className="inline-flex items-center gap-1">
                                                    {att.visibleToVendor ? (
                                                        <>
                                                            <Eye size={12} className="text-emerald-600" /> Visible loueur
                                                        </>
                                                    ) : (
                                                        <>
                                                            <EyeOff size={12} className="text-slate-400" /> Interne ZwinCar
                                                        </>
                                                    )}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <a
                                                href={att.url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="px-2.5 py-1 rounded bg-slate-100 text-slate-800 font-medium hover:bg-slate-200 inline-flex items-center gap-1"
                                            >
                                                Voir <ExternalLink size={11} />
                                            </a>
                                            {isSuperAdmin && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteAttachment(att.id)}
                                                    className="p-1.5 rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Comparateur de devis partenaires */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                        <h2 className="text-sm font-bold text-slate-900">Comparateur de Devis Partenaires</h2>
                        <div className="grid grid-cols-12 gap-2 text-xs">
                            <input
                                value={newQuoteAgency}
                                onChange={(e) => setNewQuoteAgency(e.target.value)}
                                placeholder="Agence (ex: Imad)"
                                className="col-span-4 px-2.5 py-1.5 border border-slate-200 rounded-lg"
                            />
                            <input
                                type="number"
                                value={newQuoteNetMad}
                                onChange={(e) => setNewQuoteNetMad(e.target.value)}
                                placeholder="Total NET DH"
                                className="col-span-3 px-2.5 py-1.5 border border-slate-200 rounded-lg"
                            />
                            <input
                                type="number"
                                value={newQuoteDepositMad}
                                onChange={(e) => setNewQuoteDepositMad(e.target.value)}
                                placeholder="Caution DH"
                                className="col-span-2 px-2.5 py-1.5 border border-slate-200 rounded-lg"
                            />
                            <button
                                type="button"
                                onClick={handleAddQuote}
                                className="col-span-3 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-semibold"
                            >
                                <Plus size={13} /> Ajouter
                            </button>
                        </div>
                        {quotes.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                                {quotes.map((q) => (
                                    <div
                                        key={q.id}
                                        className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-200"
                                    >
                                        <div>
                                            <strong className="text-slate-900">{q.agencyName}</strong> —{" "}
                                            <span className="font-mono font-bold text-[#C9572C]">{q.totalNetMad} DH</span>{" "}
                                            <span className="text-slate-500">(~{Math.round(q.totalNetMad / 11)} €)</span>
                                            {q.depositMad != null && (
                                                <span className="text-slate-500"> · Caution {q.depositMad} DH</span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setPartnerNetMad(String(q.totalNetMad))}
                                                className="text-emerald-700 font-semibold hover:underline"
                                            >
                                                Retenir
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setQuotes(quotes.filter((x) => x.id !== q.id))}
                                                className="text-rose-500 hover:underline"
                                            >
                                                ×
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>

                {/* Colonne latérale (1/3) */}
                <div className="space-y-5">
                    {/* Attribution Loueur */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Building2 size={16} className="text-[#C9572C]" /> Attribution Loueur
                        </h2>
                        <select
                            value={selectedPartnerId}
                            onChange={(e) => {
                                const id = e.target.value;
                                setSelectedPartnerId(id);
                                const p = partners.find((x) => x.id === id);
                                if (p) setPisteAllowed(p.pisteAllowed);
                            }}
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                            <option value="">⚠️ Non attribué</option>
                            {partners.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name} ({p.citySlug}) {p.status !== "active" ? `[${p.status}]` : ""}
                                </option>
                            ))}
                        </select>

                        {deliveryEstimate && (
                            <div className="text-xs p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900">
                                <strong>Livraison estimée ({pickupHub}) :</strong>{" "}
                                {deliveryEstimate.totalMad === 0
                                    ? "Gratuit (hub d'origine)"
                                    : `${deliveryEstimate.deliveryMad} + ${deliveryEstimate.returnMad} = ${deliveryEstimate.totalMad} DH`}
                            </div>
                        )}

                        <div className="space-y-2 text-xs">
                            <div>
                                <label className="block font-semibold text-slate-500 mb-1">
                                    Montant visible sur le portail loueur (MAD)
                                </label>
                                <input
                                    type="number"
                                    value={partnerBalanceMad}
                                    onChange={(e) => setPartnerBalanceMad(e.target.value)}
                                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg font-mono"
                                />
                            </div>
                            <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
                                <input
                                    type="checkbox"
                                    checked={pisteAllowed}
                                    onChange={(e) => setPisteAllowed(e.target.checked)}
                                />
                                <span>Autorisation pistes confirmée</span>
                            </label>
                        </div>

                        <div className="flex flex-col gap-2 pt-2">
                            <button
                                type="button"
                                onClick={handleNotifyVendor}
                                disabled={!selectedPartnerId}
                                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
                            >
                                <Send size={13} /> Attribuer & Notifier le loueur (WA + Email)
                            </button>
                            {selectedPartnerId && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedPartnerId("");
                                        setPartnerNetMad("");
                                    }}
                                    className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                                >
                                    Libérer / Désattribuer
                                </button>
                            )}
                        </div>
                    </section>

                    {/* Check-list avant remise */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <CheckSquare size={16} className="text-[#C9572C]" /> Check-list Avant Remise
                        </h2>
                        {[
                            { key: "stripePaid", label: "Acompte Stripe encaissé" },
                            { key: "licenseReceived", label: "Permis de conduire reçu" },
                            { key: "flightConfirmed", label: "N° de vol & horaires confirmés" },
                            { key: "vendorConfirmed", label: "Loueur attribué & confirmé" },
                            { key: "depositTermsValidated", label: "Caution / pistes validées par écrit" },
                        ].map((item) => (
                            <label key={item.key} className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={checklist[item.key as keyof typeof checklist]}
                                    onChange={(e) =>
                                        setChecklist({ ...checklist, [item.key]: e.target.checked })
                                    }
                                />
                                <span>{item.label}</span>
                            </label>
                        ))}
                    </section>

                    {/* Templates réponses rapides (Darija / FR / EN) */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5">
                        <h2 className="text-sm font-bold text-slate-900">Modèles Rapides (1 clic)</h2>
                        {[
                            {
                                id: "partner_dispo",
                                label: "Demander dispo au loueur (Darija)",
                                text: `السلام عليكم خويا، عندي طلب (${booking.ref}) :\n- السيارة : ${vehicleName}\n- التواريخ : ${pickupDate} (${pickupTime}) → ${returnDate} (${returnTime})\n- المدينة : ${pickupHub} (${meetingPoint})\nواش متوفرة؟ عافاك عطيني أحسن ثمن صافي (NET) ولاكوصيون. شكراً!`,
                            },
                            {
                                id: "partner_release",
                                label: "Libérer créneau loueur (Darija)",
                                text: `السلام عليكم خويا، بخصوص ${booking.ref} (${pickupDate} → ${returnDate}, ${pickupHub}) : الكليان لقا حل آخر، تقدر تطلق الحجز وشكراً بزاف!`,
                            },
                            {
                                id: "client_docs_en",
                                label: "Demander permis + vol (EN)",
                                text: `Hi ${fullName}, to speed up handover for booking ${booking.ref} (${pickupDate} at ${pickupTime}), could you send a quick photo of your driver's license (front & back) and your flight number? Thanks!`,
                            },
                            {
                                id: "client_docs_fr",
                                label: "Demander permis + vol (FR)",
                                text: `Bonjour ${fullName}, pour préparer votre contrat à l'avance (${booking.ref}, remise le ${pickupDate} à ${pickupTime}), pouvez-vous nous envoyer une photo recto/verso de votre permis et votre n° de vol ? Merci !`,
                            },
                        ].map((tpl) => (
                            <button
                                key={tpl.id}
                                type="button"
                                onClick={() => {
                                    navigator.clipboard?.writeText(tpl.text);
                                    setCopiedTpl(tpl.id);
                                    setTimeout(() => setCopiedTpl(null), 2000);
                                }}
                                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 hover:bg-slate-50 text-left text-slate-700"
                            >
                                <span>{tpl.label}</span>
                                {copiedTpl === tpl.id ? (
                                    <Check size={13} className="text-emerald-600 shrink-0" />
                                ) : (
                                    <Copy size={13} className="text-slate-400 shrink-0" />
                                )}
                            </button>
                        ))}
                    </section>

                    {/* Notes internes Ops */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
                        <h2 className="text-sm font-bold text-slate-900">Notes Internes Ops (privé)</h2>
                        <textarea
                            rows={4}
                            value={internalNotes}
                            onChange={(e) => setInternalNotes(e.target.value)}
                            placeholder="Jamais visible ni par le client ni par le loueur..."
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                        />
                    </section>

                    {/* Audit Timeline */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
                        <h2 className="text-sm font-bold text-slate-900">Historique / Audit</h2>
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                            {[...(booking.events || [])].reverse().map((ev, idx) => (
                                <div key={idx} className="text-[11px] border-l-2 border-slate-200 pl-2.5 py-0.5">
                                    <div className="font-semibold text-slate-700">{ev.type}</div>
                                    {ev.note && <div className="text-slate-500">{ev.note}</div>}
                                    <div className="text-slate-400">
                                        {new Date(ev.at).toLocaleString("fr-FR")} · {ev.actor}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
}
