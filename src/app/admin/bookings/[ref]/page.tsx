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
    Mail,
    Calculator,
    AlertTriangle,
    ShieldCheck,
    Sparkles,
} from "lucide-react";
import type {
    BookingAttachment,
    BookingPartnerQuote,
    BookingRecord,
    BookingStatus,
    Transmission,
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

const MOROCCO_HUBS = [
    { slug: "marrakech", label: "Marrakech (RAK)", airport: "RAK" },
    { slug: "agadir", label: "Agadir (AGA)", airport: "AGA" },
    { slug: "casablanca", label: "Casablanca (CMN)", airport: "CMN" },
    { slug: "rabat", label: "Rabat (RBA)", airport: "RBA" },
    { slug: "tanger", label: "Tanger (TNG)", airport: "TNG" },
    { slug: "fes", label: "Fès (FEZ)", airport: "FEZ" },
    { slug: "nador", label: "Nador (NDR)", airport: "NDR" },
    { slug: "ouarzazate", label: "Ouarzazate (OZZ)", airport: "OZZ" },
    { slug: "essaouira", label: "Essaouira (ESU)", airport: "ESU" },
    { slug: "oujda", label: "Oujda (OUD)", airport: "OUD" },
    { slug: "tetouan", label: "Tétouan (TTU)", airport: "TTU" },
];

const UPSELL_OPTIONS = [
    { id: "conducteur-additionnel", label: "2ème Conducteur" },
    { id: "siege-bebe", label: "Siège Enfant / Rehausseur" },
    { id: "esim-maroc", label: "eSIM Maroc 20 Go" },
    { id: "badge-jawaz", label: "Pass Jawaz" },
    { id: "restitution-flexible", label: "Restitution Flexible (+3h)" },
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
    const [isDirty, setIsDirty] = useState(false);
    const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

    // Editable fields
    const [status, setStatus] = useState<BookingStatus>("confirmed");
    const [fullName, setFullName] = useState("");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [flightNumber, setFlightNumber] = useState("");
    const [clientNotes, setClientNotes] = useState("");

    // KYC fields
    const [kycLicenseNumber, setKycLicenseNumber] = useState("");
    const [kycDriverAge, setKycDriverAge] = useState("");
    const [kycVerified, setKycVerified] = useState(false);

    // Rental fields
    const [vehicleName, setVehicleName] = useState("");
    const [transmission, setTransmission] = useState<Transmission>("Manuelle");
    const [pickupHub, setPickupHub] = useState("marrakech");
    const [returnHub, setReturnHub] = useState("marrakech");
    const [pickupDate, setPickupDate] = useState("");
    const [pickupTime, setPickupTime] = useState("");
    const [returnDate, setReturnDate] = useState("");
    const [returnTime, setReturnTime] = useState("");
    const [meetingPoint, setMeetingPoint] = useState("");

    // Finance & Upsells
    const [totalEur, setTotalEur] = useState(0);
    const [paidEur, setPaidEur] = useState(0);
    const [balanceMad, setBalanceMad] = useState(0);
    const [hasZeroDeposit, setHasZeroDeposit] = useState(true);
    const [depositEur, setDepositEur] = useState(0);
    const [upsells, setUpsells] = useState<string[]>([]);

    // Partner
    const [selectedPartnerId, setSelectedPartnerId] = useState("");
    const [partnerNetMad, setPartnerNetMad] = useState("");
    const [partnerBalanceMad, setPartnerBalanceMad] = useState("");
    const [pisteAllowed, setPisteAllowed] = useState(false);
    const [notifyFallback, setNotifyFallback] = useState<{ url: string; message: string } | null>(null);
    const [notifying, setNotifying] = useState(false);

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

    // Attachments upload
    const [uploadCategory, setUploadCategory] = useState<BookingAttachment["category"]>("license");
    const [uploadVisible, setUploadVisible] = useState(true);
    const [uploadLabel, setUploadLabel] = useState("");
    const [uploading, setUploading] = useState(false);

    // Stripe link & Client email
    const [stripeAmountEur, setStripeAmountEur] = useState("");
    const [stripeSendEmail, setStripeSendEmail] = useState(true);
    const [stripeSendWa, setStripeSendWa] = useState(true);
    const [stripeGenerating, setStripeGenerating] = useState(false);
    const [lastStripeUrl, setLastStripeUrl] = useState<string | null>(null);
    const [resendingEmail, setResendingEmail] = useState(false);

    const markDirty = () => setIsDirty(true);

    const hydrate = (b: BookingRecord) => {
        setBooking(b);
        setStatus(b.status);
        setFullName(b.client.fullName || "");
        setPhone(b.client.phone || "");
        setEmail(b.client.email || "");
        setFlightNumber(b.client.flightNumber || "");
        setClientNotes(b.client.notes || "");

        setKycLicenseNumber(b.kyc?.licenseNumber || "");
        setKycDriverAge(b.kyc?.driverAge ? String(b.kyc.driverAge) : "");
        setKycVerified(Boolean(b.kyc?.verified));

        setVehicleName(b.rental.vehicleName || "");
        setTransmission(b.rental.transmission === "Automatique" ? "Automatique" : "Manuelle");
        setPickupHub((b.rental.pickupHub || "marrakech").toLowerCase());
        setReturnHub((b.rental.returnHub || b.rental.pickupHub || "marrakech").toLowerCase());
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
        setUpsells(Array.isArray(b.quote.upsells) ? b.quote.upsells : []);

        setSelectedPartnerId(b.assignedVendor?.id || "");
        setPartnerNetMad(
            b.assignedVendor?.netCostMad != null ? String(b.assignedVendor.netCostMad) : ""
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
        setIsDirty(false);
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

    // Warn before closing tab with unsaved edits
    useEffect(() => {
        const handler = (e: BeforeUnloadEvent) => {
            if (!isDirty) return;
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", handler);
        return () => window.removeEventListener("beforeunload", handler);
    }, [isDirty]);

    const selectedPartner = useMemo(
        () => partners.find((p) => p.id === selectedPartnerId) || null,
        [partners, selectedPartnerId]
    );

    const deliveryEstimate = useMemo(() => {
        if (!selectedPartner || !pickupHub) return null;
        return getDeliveryFeeForCity(selectedPartner, pickupHub);
    }, [selectedPartner, pickupHub]);

    const expectedBalanceMad = Math.max(0, totalEur - paidEur) * 11;

    const marginStats = useMemo(() => {
        const netMad = Number(partnerNetMad) || 0;
        const netEur = netMad > 0 ? Math.round(netMad / 11) : 0;
        const marginEur = netMad > 0 ? totalEur - netEur : null;
        const marginPct = marginEur !== null && totalEur > 0 ? Math.round((marginEur / totalEur) * 100) : null;
        return { netMad, netEur, marginEur, marginPct };
    }, [totalEur, partnerNetMad]);

    const handleSave = async (customAudit?: string, overrides?: { forceUnassign?: boolean }) => {
        if (!booking) return false;
        setSaving(true);
        setToast(null);
        try {
            const partnerIdToSave = overrides?.forceUnassign ? "" : selectedPartnerId;
            const partner = partners.find((p) => p.id === partnerIdToSave);
            const assignedVendorPayload = partnerIdToSave
                ? {
                      id: partner?.id || booking.assignedVendor?.id || partnerIdToSave,
                      name: partner?.name || booking.assignedVendor?.name || "Partenaire",
                      phone: partner?.whatsappPhone || booking.assignedVendor?.phone || "",
                      email: partner?.email || booking.assignedVendor?.email,
                      lang: partner?.preferredLang || booking.assignedVendor?.lang || "fr",
                      balanceMad: Number(partnerBalanceMad) || balanceMad,
                      ...(isSuperAdmin ? { netCostMad: Number(partnerNetMad) || undefined } : {}),
                      pisteAllowed,
                  }
                : null;

            const hubMeta = MOROCCO_HUBS.find((h) => h.slug === pickupHub);
            const nextUpsells = hasZeroDeposit
                ? Array.from(new Set(["franchise-zero", ...upsells]))
                : upsells.filter((u) => u !== "franchise-zero");

            const res = await fetch(`/api/admin/bookings/${encodeURIComponent(booking.ref)}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    status,
                    client: { fullName, phone, email, flightNumber, notes: clientNotes },
                    kyc:
                        kycLicenseNumber.trim() || kycDriverAge || kycVerified
                            ? {
                                  licenseNumber: kycLicenseNumber.trim(),
                                  driverAge: Number(kycDriverAge) || 25,
                                  verified: kycVerified,
                              }
                            : undefined,
                    rental: {
                        vehicleName,
                        transmission,
                        pickupHub,
                        returnHub,
                        hubName: hubMeta ? hubMeta.label.split(" (")[0] : booking.rental.hubName,
                        airportCode: hubMeta ? hubMeta.airport : booking.rental.airportCode,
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
                        upsells: nextUpsells,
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
            return true;
        } catch (e) {
            setToast({ kind: "err", text: e instanceof Error ? e.message : "Erreur sauvegarde" });
            return false;
        } finally {
            setSaving(false);
        }
    };

    const handleUnassign = async () => {
        if (!confirm("Libérer / désattribuer ce loueur immédiatement et sauvegarder ?")) return;
        setSelectedPartnerId("");
        setPartnerNetMad("");
        setNotifyFallback(null);
        await handleSave("Loueur désattribué / créneau libéré", { forceUnassign: true });
    };

    const handleNotifyVendor = async () => {
        if (!booking || !selectedPartnerId) {
            setToast({ kind: "err", text: "Sélectionne d'abord un loueur partenaire." });
            return;
        }
        setNotifying(true);
        setNotifyFallback(null);
        const savedOk = await handleSave("Attribution partenaire avant notification");
        if (!savedOk) {
            setNotifying(false);
            return;
        }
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
            if (!data.whatsappSent && data.whatsappUrl) {
                setNotifyFallback({ url: data.whatsappUrl, message: data.message || "" });
            }
            setToast({
                kind: "ok",
                text: data.whatsappSent
                    ? `Loueur notifié ! (WhatsApp API: OK · Email: ${data.emailSent ? "OK" : "non"})`
                    : `Attribution sauvée ! WhatsApp API bloqué (fenêtre 24h) — utilise le bouton vert "Ouvrir WhatsApp (wa.me)" ci-dessous.`,
            });
            await load();
        } catch (e) {
            setToast({ kind: "err", text: e instanceof Error ? e.message : "Erreur notification" });
        } finally {
            setNotifying(false);
        }
    };

    const handleResendConfirmation = async () => {
        if (!booking) return;
        if (!confirm(`Renvoyer l'email officiel de confirmation + voucher à ${email} ?`)) return;
        setResendingEmail(true);
        setToast(null);
        try {
            const res = await fetch("/api/booking/send-confirmation", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ref: booking.ref, token: booking.accessToken }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Échec renvoi email");
            setToast({ kind: "ok", text: `Email de confirmation renvoyé à ${email} !` });
        } catch (e) {
            setToast({ kind: "err", text: e instanceof Error ? e.message : "Erreur envoi email" });
        } finally {
            setResendingEmail(false);
        }
    };

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const fileList = Array.from(e.target.files || []);
        if (fileList.length === 0 || !booking) return;
        setUploading(true);
        setToast(null);
        try {
            let lastBooking: BookingRecord | null = null;
            for (let i = 0; i < fileList.length; i++) {
                const file = fileList[i];
                const fd = new FormData();
                fd.append("file", file);
                fd.append("category", uploadCategory);
                fd.append("visibleToVendor", String(uploadVisible));
                if (uploadLabel.trim()) {
                    fd.append("label", fileList.length > 1 ? `${uploadLabel.trim()} (${i + 1})` : uploadLabel.trim());
                }
                const res = await fetch(`/api/admin/bookings/${encodeURIComponent(booking.ref)}/attachments`, {
                    method: "POST",
                    body: fd,
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || `Upload impossible (${file.name})`);
                lastBooking = data.booking;
            }
            if (lastBooking) hydrate(lastBooking);
            setUploadLabel("");
            setToast({ kind: "ok", text: `${fileList.length} document(s) ajouté(s) !` });
        } catch (err) {
            setToast({ kind: "err", text: err instanceof Error ? err.message : "Erreur upload" });
        } finally {
            setUploading(false);
            e.target.value = "";
        }
    };

    const handleToggleAttachmentVisibility = async (att: BookingAttachment) => {
        if (!booking) return;
        try {
            const res = await fetch(`/api/admin/bookings/${encodeURIComponent(booking.ref)}/attachments`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ attachmentId: att.id, visibleToVendor: !att.visibleToVendor }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Modification impossible");
            hydrate(data.booking);
            setToast({
                kind: "ok",
                text: `"${att.name}" → ${!att.visibleToVendor ? "Visible par le loueur" : "Masqué (interne ZwinCar)"}`,
            });
        } catch (err) {
            setToast({ kind: "err", text: err instanceof Error ? err.message : "Erreur visibilité" });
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
            quotedAt: new Date().toISOString(),
        };
        setQuotes([...quotes, q]);
        setNewQuoteAgency("");
        setNewQuoteNetMad("");
        setNewQuoteDepositMad("");
        markDirty();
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
    const cleanPartnerPhone = (selectedPartner?.whatsappPhone || booking.assignedVendor?.phone || "").replace(/\D/g, "");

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
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-lg font-bold text-slate-900 font-mono">{booking.ref}</h1>
                            <select
                                value={status}
                                onChange={(e) => {
                                    setStatus(e.target.value as BookingStatus);
                                    markDirty();
                                }}
                                className="text-xs font-semibold px-2.5 py-1 rounded-full border border-slate-300 bg-slate-50 text-slate-800"
                            >
                                {STATUS_OPTIONS.map((o) => (
                                    <option key={o.value} value={o.value}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                            {isDirty && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                                    <AlertTriangle size={11} /> Modifications non enregistrées
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-slate-500">
                            {fullName} · {vehicleName} ({transmission}) · {booking.rental.days} j
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href={`/admin/copilot?${new URLSearchParams({
                            ref: booking.ref,
                            ...(phone ? { phone } : {}),
                            ...(email ? { email } : {}),
                        }).toString()}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg bg-[#C9572C]/10 text-[#C9572C] border border-[#C9572C]/30 hover:bg-[#C9572C]/20"
                    >
                        <Sparkles size={13} /> Copilot IA
                    </Link>
                    <a
                        href={`/booking/${booking.ref}?t=${booking.accessToken}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-800 hover:bg-slate-200"
                    >
                        Voucher client <ExternalLink size={12} />
                    </a>
                    {email && (
                        <button
                            type="button"
                            onClick={handleResendConfirmation}
                            disabled={resendingEmail}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                            <Mail size={13} /> {resendingEmail ? "Envoi..." : "Renvoyer confirmation"}
                        </button>
                    )}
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
                        className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg text-white disabled:opacity-50 transition ${
                            isDirty
                                ? "bg-[#C9572C] hover:bg-[#b24b24] ring-2 ring-[#C9572C]/40"
                                : "bg-slate-900 hover:bg-slate-800"
                        }`}
                    >
                        <Save size={14} /> {saving ? "Enregistrement..." : "Enregistrer"}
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
                    {/* Client, Vol & KYC */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <User size={16} className="text-[#C9572C]" /> Client, Vol & Permis (KYC)
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Nom complet</label>
                                <input
                                    value={fullName}
                                    onChange={(e) => {
                                        setFullName(e.target.value);
                                        markDirty();
                                    }}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Téléphone / WhatsApp</label>
                                <input
                                    value={phone}
                                    onChange={(e) => {
                                        setPhone(e.target.value);
                                        markDirty();
                                    }}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Email</label>
                                <input
                                    value={email}
                                    onChange={(e) => {
                                        setEmail(e.target.value);
                                        markDirty();
                                    }}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center gap-1">
                                    <Plane size={12} /> N° de Vol (aller / retour)
                                </label>
                                <input
                                    value={flightNumber}
                                    onChange={(e) => {
                                        setFlightNumber(e.target.value);
                                        markDirty();
                                    }}
                                    placeholder="Ex: LO164, I21853..."
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                                />
                            </div>
                        </div>

                        {/* KYC structuré */}
                        <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end text-xs">
                            <div>
                                <label className="block font-semibold text-slate-500 mb-1 flex items-center gap-1">
                                    <ShieldCheck size={12} /> N° Permis de conduire
                                </label>
                                <input
                                    value={kycLicenseNumber}
                                    onChange={(e) => {
                                        setKycLicenseNumber(e.target.value);
                                        markDirty();
                                    }}
                                    placeholder="Ex: 32701497-M"
                                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white font-mono"
                                />
                            </div>
                            <div>
                                <label className="block font-semibold text-slate-500 mb-1">Âge conducteur</label>
                                <input
                                    type="number"
                                    value={kycDriverAge}
                                    onChange={(e) => {
                                        setKycDriverAge(e.target.value);
                                        markDirty();
                                    }}
                                    placeholder="Ex: 43"
                                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                                />
                            </div>
                            <label className="inline-flex items-center gap-2 py-2 cursor-pointer font-semibold text-slate-700">
                                <input
                                    type="checkbox"
                                    checked={kycVerified}
                                    onChange={(e) => {
                                        setKycVerified(e.target.checked);
                                        markDirty();
                                    }}
                                />
                                Permis vérifié ✅
                            </label>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-500 mb-1">
                                Notes dossier (visible loueur — ex: pistes Agafay OK, pneus exclus)
                            </label>
                            <textarea
                                rows={2}
                                value={clientNotes}
                                onChange={(e) => {
                                    setClientNotes(e.target.value);
                                    markDirty();
                                }}
                                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                            />
                        </div>
                    </section>

                    {/* Trajet, Véhicule & Options */}
                    <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Calendar size={16} className="text-[#C9572C]" /> Trajet, Dates, Véhicule & Options
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Véhicule</label>
                                <input
                                    value={vehicleName}
                                    onChange={(e) => {
                                        setVehicleName(e.target.value);
                                        markDirty();
                                    }}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Boîte de vitesses</label>
                                <select
                                    value={transmission}
                                    onChange={(e) => {
                                        setTransmission(e.target.value as Transmission);
                                        markDirty();
                                    }}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                                >
                                    <option value="Manuelle">Manuelle</option>
                                    <option value="Automatique">Automatique</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Ville de prise en charge</label>
                                <select
                                    value={pickupHub}
                                    onChange={(e) => {
                                        setPickupHub(e.target.value);
                                        markDirty();
                                    }}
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
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Ville de restitution</label>
                                <select
                                    value={returnHub}
                                    onChange={(e) => {
                                        setReturnHub(e.target.value);
                                        markDirty();
                                    }}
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
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Prise en charge (Date / Heure)</label>
                                <div className="flex gap-2">
                                    <input
                                        type="date"
                                        value={pickupDate}
                                        onChange={(e) => {
                                            setPickupDate(e.target.value);
                                            markDirty();
                                        }}
                                        className="flex-1 px-2.5 py-2 border border-slate-200 rounded-lg"
                                    />
                                    <input
                                        type="time"
                                        value={pickupTime}
                                        onChange={(e) => {
                                            setPickupTime(e.target.value);
                                            markDirty();
                                        }}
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
                                        onChange={(e) => {
                                            setReturnDate(e.target.value);
                                            markDirty();
                                        }}
                                        className="flex-1 px-2.5 py-2 border border-slate-200 rounded-lg"
                                    />
                                    <input
                                        type="time"
                                        value={returnTime}
                                        onChange={(e) => {
                                            setReturnTime(e.target.value);
                                            markDirty();
                                        }}
                                        className="w-28 px-2.5 py-2 border border-slate-200 rounded-lg"
                                    />
                                </div>
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-semibold text-slate-500 mb-1">
                                    Point de rendez-vous exact (Aéroport / Riad / Hôtel)
                                </label>
                                <input
                                    value={meetingPoint}
                                    onChange={(e) => {
                                        setMeetingPoint(e.target.value);
                                        markDirty();
                                    }}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                                />
                            </div>
                        </div>

                        {/* Options / Upsells */}
                        <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                                Options incluses
                            </div>
                            <div className="flex flex-wrap gap-3 text-xs">
                                {UPSELL_OPTIONS.map((opt) => {
                                    const checked = upsells.includes(opt.id);
                                    return (
                                        <label key={opt.id} className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={(e) => {
                                                    const next = e.target.checked
                                                        ? [...upsells, opt.id]
                                                        : upsells.filter((u) => u !== opt.id);
                                                    setUpsells(next);
                                                    markDirty();
                                                }}
                                            />
                                            <span>{opt.label}</span>
                                        </label>
                                    );
                                })}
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
                                    onChange={(e) => {
                                        setTotalEur(Number(e.target.value) || 0);
                                        markDirty();
                                    }}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Payé Stripe (€)</label>
                                <input
                                    type="number"
                                    value={paidEur}
                                    onChange={(e) => {
                                        setPaidEur(Number(e.target.value) || 0);
                                        markDirty();
                                    }}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-emerald-700 font-bold"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Solde Client (MAD)</label>
                                <input
                                    type="number"
                                    value={balanceMad}
                                    onChange={(e) => {
                                        setBalanceMad(Number(e.target.value) || 0);
                                        markDirty();
                                    }}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                                />
                                {balanceMad !== expectedBalanceMad && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setBalanceMad(expectedBalanceMad);
                                            markDirty();
                                        }}
                                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#C9572C] hover:underline"
                                    >
                                        <Calculator size={11} /> Recalculer → {expectedBalanceMad} MAD
                                    </button>
                                )}
                            </div>
                            {isSuperAdmin && (
                                <div>
                                    <label className="block text-xs font-semibold text-slate-500 mb-1">Coût NET Loueur (MAD)</label>
                                    <input
                                        type="number"
                                        value={partnerNetMad}
                                        onChange={(e) => {
                                            setPartnerNetMad(e.target.value);
                                            markDirty();
                                        }}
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
                                    onChange={(e) => {
                                        setHasZeroDeposit(e.target.checked);
                                        markDirty();
                                    }}
                                />
                                <span className="font-semibold text-slate-700">Pack Sérénité (0 € caution & Franchise Zéro)</span>
                            </label>
                            {!hasZeroDeposit && (
                                <div className="flex items-center gap-2">
                                    <span>Caution (€) :</span>
                                    <input
                                        type="number"
                                        value={depositEur}
                                        onChange={(e) => {
                                            setDepositEur(Number(e.target.value) || 0);
                                            markDirty();
                                        }}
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
                                placeholder="Libellé (ex: Permis recto/verso)"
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
                                {uploading ? "Upload..." : "Ajouter fichier(s)"}
                                <input type="file" multiple onChange={handleUpload} disabled={uploading} className="hidden" />
                            </label>
                        </div>

                        {(booking.attachments || []).length === 0 ? (
                            <p className="text-xs text-slate-400 italic">
                                Aucune pièce jointe pour le moment (tu peux sélectionner plusieurs fichiers à la fois, ex: permis recto + verso).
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
                                            <div className="text-slate-500 flex items-center gap-2 mt-0.5 flex-wrap">
                                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                                    {CAT_LABEL[att.category] || att.category}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleAttachmentVisibility(att)}
                                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border transition ${
                                                        att.visibleToVendor
                                                            ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                                                            : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                                                    }`}
                                                    title="Cliquer pour basculer la visibilité côté loueur"
                                                >
                                                    {att.visibleToVendor ? (
                                                        <>
                                                            <Eye size={11} /> Visible loueur
                                                        </>
                                                    ) : (
                                                        <>
                                                            <EyeOff size={11} /> Interne ZwinCar
                                                        </>
                                                    )}
                                                </button>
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
                                            {isSuperAdmin && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setPartnerNetMad(String(q.totalNetMad));
                                                        markDirty();
                                                    }}
                                                    className="text-emerald-700 font-semibold hover:underline"
                                                >
                                                    Retenir
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setQuotes(quotes.filter((x) => x.id !== q.id));
                                                    markDirty();
                                                }}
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
                                markDirty();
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
                                    Montant à encaisser sur place (portail loueur, MAD)
                                </label>
                                <input
                                    type="number"
                                    value={partnerBalanceMad}
                                    onChange={(e) => {
                                        setPartnerBalanceMad(e.target.value);
                                        markDirty();
                                    }}
                                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg font-mono"
                                />
                            </div>
                            <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
                                <input
                                    type="checkbox"
                                    checked={pisteAllowed}
                                    onChange={(e) => {
                                        setPisteAllowed(e.target.checked);
                                        markDirty();
                                    }}
                                />
                                <span>Autorisation pistes confirmée</span>
                            </label>
                        </div>

                        <div className="flex flex-col gap-2 pt-2">
                            <button
                                type="button"
                                onClick={handleNotifyVendor}
                                disabled={!selectedPartnerId || notifying}
                                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
                            >
                                <Send size={13} /> {notifying ? "Envoi..." : "Attribuer & Notifier le loueur"}
                            </button>

                            {notifyFallback && (
                                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-2 text-xs">
                                    <div className="font-semibold text-amber-900">
                                        Fenêtre Meta 24h expirée — envoie en 1 clic via WhatsApp :
                                    </div>
                                    <div className="flex gap-2">
                                        <a
                                            href={notifyFallback.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700"
                                        >
                                            <MessageCircle size={13} /> Ouvrir wa.me ↗
                                        </a>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                navigator.clipboard?.writeText(notifyFallback.message);
                                                setCopiedTpl("notify_msg");
                                                setTimeout(() => setCopiedTpl(null), 2000);
                                            }}
                                            className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold"
                                        >
                                            {copiedTpl === "notify_msg" ? "Copié !" : "Copier"}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {cleanPartnerPhone && (
                                <a
                                    href={`https://wa.me/${cleanPartnerPhone}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                                >
                                    <MessageCircle size={13} /> Chat WhatsApp direct loueur ↗
                                </a>
                            )}

                            {selectedPartnerId && (
                                <button
                                    type="button"
                                    onClick={handleUnassign}
                                    className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                                >
                                    Libérer / Désattribuer (sauvegarde auto)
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
                                    onChange={(e) => {
                                        setChecklist({ ...checklist, [item.key]: e.target.checked });
                                        markDirty();
                                    }}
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
                                text: `السلام عليكم خويا، عندي طلب (${booking.ref}) :\n- السيارة : ${vehicleName} (${transmission})\n- التواريخ : ${pickupDate} (${pickupTime}) → ${returnDate} (${returnTime})\n- المدينة : ${pickupHub} → ${returnHub} (${meetingPoint})\nواش متوفرة؟ عافاك عطيني أحسن ثمن صافي (NET) ولاكوصيون. شكراً!`,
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
                            onChange={(e) => {
                                setInternalNotes(e.target.value);
                                markDirty();
                            }}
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
