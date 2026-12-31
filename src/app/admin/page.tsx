"use client";

import React, { useState, useEffect } from "react";
import { Search, ExternalLink, RefreshCw, Send, Plus } from "lucide-react";
import Performance, { type Segment } from "./Performance";
import AssignPartnerModal, { type AssignableBooking } from "./AssignPartnerModal";
import ManualBookingModal from "./ManualBookingModal";
import { buildPartnerWhatsAppUrl } from "@/lib/vendor-dispatch";
import { partnerReminderText } from "@/lib/ops-digest";
import type { Report } from "@/lib/admin-report";
import type { UpcomingItem } from "@/lib/ops-digest";
import type { listAllVendorAgencies } from "@/lib/vendor-store";
type Overview = {
  analytics: Report;
  upcoming: UpcomingItem[];
  today: string;
  hubs: string[];
  agencies: ReturnType<typeof listAllVendorAgencies>;
};
type Radar = {
  page: number;
  pages: number;
  total: number;
  bookings: Array<{
    ref: string;
    accessToken: string;
    createdAt: string;
    source: string;
    clientName: string;
    clientPhone: string;
    clientEmail?: string;
    flightNumber: string | null;
    vehicleName: string;
    pickupHub: string;
    hubName?: string;
    airportCode?: string;
    meetingPointDetail?: string;
    pickupDate: string;
    pickupTime?: string;
    returnDate: string;
    returnTime?: string;
    days: number;
    totalEur: number;
    acompteEur: number;
    balanceEur: number;
    balanceMad?: number;
    hasZeroDeposit?: boolean;
    depositEur?: number;
    assignedVendor?: {
      id: string;
      name: string;
      phone: string;
      lang: "fr" | "ar";
      balanceMad?: number;
      assignedAt: string;
    } | null;
    status: string;
  }>;
};
const statuses: Record<string, string> = {
  awaiting_payment: "Paiement en attente",
  confirmed: "Confirmé",
  checked_in: "En cours",
  checked_out: "Restitué",
  completed: "Clôturé",
  cancelled: "Annulé",
  no_show: "Absent",
  expired: "Expiré",
};

function useOverview<T>(query: string | null, revision: number) {
  const [result, setResult] = useState<{
    key: string;
    value?: T;
    error?: string;
  }>();
  const key = query + "#" + revision;
  useEffect(() => {
    if (query === null) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          const radarRequest = query.startsWith("view=radar&");
          const res = await fetch(
            "/api/admin/overview" + (radarRequest ? "" : "?" + query),
            {
              method: radarRequest ? "POST" : "GET",
              body: radarRequest ? query : undefined,
              signal: controller.signal,
              cache: "no-store",
            },
          );
          if (!res.ok)
            throw new Error(
              res.status === 401
                ? "Session expirée. Reconnectez-vous."
                : res.status === 429
                  ? "Trop de requêtes. Réessayez dans une minute."
                  : "Chargement impossible. Réessayez.",
            );
          const value = await res.json();
          if (!controller.signal.aborted) setResult({ key, value });
        } catch (e) {
          if (!controller.signal.aborted)
            setResult({
              key,
              error: e instanceof Error ? e.message : "Erreur réseau",
            });
        }
      },
      query.includes("view=radar") ? 350 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, key]);
  return result?.key === key ? result : undefined;
}

const TAB_SLUGS: Record<string, string> = {
  "Vue générale": "overview",
  Acquisition: "acquisition",
  Offre: "offre",
  Opérations: "operations",
};
const SLUG_TO_TAB: Record<string, string> = Object.fromEntries(
  Object.entries(TAB_SLUGS).map(([label, slug]) => [slug, label])
);

export default function AdminDashboardPage() {
  const [tab, setTab] = useState("Vue générale");
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("tab");
    if (param && SLUG_TO_TAB[param]) {
      setTab(SLUG_TO_TAB[param]);
    }
  }, []);
  useEffect(() => {
    const slug = TAB_SLUGS[tab] || "overview";
    const url = new URL(window.location.href);
    if (url.searchParams.get("tab") !== slug) {
      url.searchParams.set("tab", slug);
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  }, [tab]);
  const [revision, refresh] = useState(0);
  const fetchData = () => refresh((n) => n + 1);
  const [range, setRange] = useState("30");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [segment, setSegment] = useState<Segment | null>(null);
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [hubFilter, setHubFilter] = useState("");
  const query = new URLSearchParams({ range, ...custom }).toString();
  const result = useOverview<Overview>(query, revision);
  const data = result?.value;
  const loading = !result;
  const operations = tab === "Opérations";
  const radar = useOverview<Radar>(
    operations
      ? new URLSearchParams({
          view: "radar",
          range,
          ...custom,
          ...segment,
          page: String(page),
          q: searchQuery,
          status: statusFilter,
          hub: hubFilter,
        }).toString()
      : null,
    revision,
  );
  function open(segment: Segment | null) {
    setTab("Opérations");
    setSegment(segment);
    setPage(1);
    setSearchQuery("");
    setStatusFilter("");
    setHubFilter("");
  }
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [assigningBooking, setAssigningBooking] = useState<AssignableBooking | null>(null);
  const [showManualModal, setShowManualModal] = useState(false);

  const toggleAgencyStatus = async (
    agencyId: string,
    currentStatus: string,
  ) => {
    const nextStatus = currentStatus === "active" ? "suspended" : "active";
    try {
      const res = await fetch(`/api/admin/agencies/${agencyId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        setActionMsg(`Statut agence mis à jour : ${nextStatus}`);
        fetchData();
        setTimeout(() => setActionMsg(null), 3000);
      } else setActionMsg("Impossible de modifier le statut.");
    } catch {
      setActionMsg("Erreur réseau lors du changement de statut.");
    }
  };

  const bookings = radar?.value?.bookings || [];
  const agencies = data?.agencies || [];
  const active = agencies.filter((a) => a.status === "active");
  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <header className="flex flex-wrap gap-3 justify-between items-center">
        <h1 className="text-2xl font-black tracking-tight text-slate-900">
          Activité ZwinCar
        </h1>
        <div className="flex gap-2.5 text-xs font-bold items-center">
          <button
            onClick={() => setShowManualModal(true)}
            className="flex gap-1.5 items-center bg-[#C9572C] hover:bg-[#B24922] text-white rounded-xl px-3 py-2.5 transition cursor-pointer"
          >
            <Plus size={14} />
            Résa manuelle
          </button>
          <button onClick={fetchData} className="flex gap-2 items-center p-2">
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Actualiser
          </button>
          <a
            href="/vendor/dashboard"
            target="_blank"
            className="bg-slate-900 text-white rounded-xl p-3"
          >
            Espace loueur
          </a>
        </div>
      </header>
      <nav className="flex flex-wrap border-b border-slate-200 gap-x-4 text-sm font-bold">
        {["Vue générale", "Acquisition", "Offre", "Opérations"].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            className={
              "py-3 border-b-2 " +
              (tab === t
                ? "text-[#B84A23] border-[#C9572C]"
                : "text-slate-600 border-transparent")
            }
            onClick={() => (t === "Opérations" ? open(null) : setTab(t))}
          >
            {t}
          </button>
        ))}
      </nav>
      {!operations && (
        <div className="flex flex-wrap gap-2 items-center text-xs">
          {["7", "30", "90", "all"].map((n) => (
            <button
              key={n}
              aria-pressed={range === n}
              onClick={() => setRange(n)}
              className={
                "rounded-lg p-2.5 font-bold " +
                (range === n
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200")
              }
            >
              {n === "all" ? "Historique" : n + " j"}
            </button>
          ))}
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const from = String(f.get("from")),
                to = String(f.get("to"));
              if (from > to) {
                setActionMsg("La date de début doit précéder la fin.");
                return;
              }
              setActionMsg(null);
              setCustom({ from, to });
              setRange("custom");
            }}
          >
            {["from", "to"].map((name) => (
              <input
                key={name}
                type="date"
                name={name}
                min="1900-01-01"
                max={data?.today}
                required
                aria-label={name === "from" ? "Début" : "Fin"}
                className="border rounded-lg p-2"
              />
            ))}
            <button
              className={
                "p-2 rounded-lg " +
                (range === "custom"
                  ? "bg-slate-900 text-white"
                  : "bg-white border")
              }
            >
              Appliquer
            </button>
          </form>
        </div>
      )}
      {result?.error && (
        <p role="alert" className="text-red-700">
          {result.error}
        </p>
      )}
      {loading && <p role="status">Chargement…</p>}
      {data && !operations && (
        <Performance
          key={query}
          report={data.analytics}
          tab={tab}
          open={open}
        />
      )}
      {data && tab === "Offre" && (
        <p className="text-sm">
          {active.length} agences actives ·{" "}
          {active.reduce((a, b) => a + b.fleetCount, 0)} véhicules enregistrés.
          Les dossiers ne sont pas encore reliés à une agence individuelle.
        </p>
      )}
      {actionMsg && (
        <div className="p-3 rounded-xl bg-slate-100 text-xs font-bold text-slate-800">
          {actionMsg}
        </div>
      )}

      {data && operations && (
        <>
          <div className="text-sm rounded-2xl bg-white border border-slate-200 p-4">
            Soldes prévus sur les 30 prochains jours ·{" "}
            {data.analytics.forecast.pickups} remises confirmées ·{" "}
            <b>
              {data.analytics.forecast.balanceMad.toLocaleString("fr-FR")} MAD
            </b>{" "}
            (≈ {data.analytics.forecast.balanceEur.toLocaleString("fr-FR")} €)
          </div>
          {!segment && (
            <>
              {" "}
              {/* À venir : remises et retours des 7 prochains jours, avec ce qui manque */}
              <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
                    À venir — 7 jours ({(data?.upcoming || []).length})
                  </h2>
                  <span className="text-[11px] text-slate-500">
                    {
                      (data?.upcoming || []).filter((u) => u.missing.length > 0)
                        .length
                    }{" "}
                    dossier(s) à compléter
                  </span>
                </div>
                {(data?.upcoming || []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Aucune remise ni aucun retour dans les 7 prochains jours.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-[10px] uppercase text-slate-400">
                          <th className="py-2 pr-3">Quand</th>
                          <th className="py-2 pr-3">Type</th>
                          <th className="py-2 pr-3">Dossier</th>
                          <th className="py-2 pr-3">Client</th>
                          <th className="py-2 pr-3">Ville / véhicule</th>
                          <th className="py-2 pr-3">Vol</th>
                          <th className="py-2 pr-3">Solde</th>
                          <th className="py-2 pr-3">Partenaire</th>
                          <th className="py-2">À régler</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(data?.upcoming || []).map((u) => {
                          const partner = u.assignedVendor;
                          const reminderUrl = partner?.phone
                            ? buildPartnerWhatsAppUrl(
                                partner.phone,
                                partnerReminderText(
                                  [u],
                                  data.today,
                                  u.date,
                                  partner.name,
                                  partner.lang,
                                ),
                              )
                            : null;
                          return (
                            <tr
                              key={`${u.ref}-${u.kind}`}
                              className="border-t border-slate-100 align-top"
                            >
                              <td className="py-2 pr-3 font-bold whitespace-nowrap">
                                {u.date === data?.today
                                  ? "Aujourd'hui"
                                  : u.date < data?.today
                                    ? `En retard (${u.date})`
                                    : u.date}{" "}
                                · {u.time}
                              </td>
                              <td className="py-2 pr-3">
                                {u.kind === "pickup" ? "🔑 Remise" : "↩️ Retour"}
                              </td>
                              <td className="py-2 pr-3 font-mono">{u.ref}</td>
                              <td className="py-2 pr-3">
                                {u.clientName}
                                <div className="text-slate-500">
                                  {u.clientPhone}
                                </div>
                              </td>
                              <td className="py-2 pr-3">
                                {u.hubName}
                                <div className="text-slate-500">
                                  {u.vehicleName}
                                </div>
                              </td>
                              <td className="py-2 pr-3 font-mono">
                                {u.kind === "pickup"
                                  ? (u.flightNumber ?? "—")
                                  : ""}
                              </td>
                              <td className="py-2 pr-3 whitespace-nowrap">
                                {u.kind === "pickup" ? `${u.balanceMad} MAD` : ""}
                              </td>
                              <td className="py-2 pr-3 whitespace-nowrap">
                                {partner ? (
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-emerald-700">
                                      ✓ {(partner.name || "Partenaire").split(" ")[0]}
                                    </span>
                                    {reminderUrl && (
                                      <a
                                        href={reminderUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-1.5 py-0.5 rounded bg-[#25D366] text-white text-[10px] font-bold hover:opacity-90"
                                        title={`Envoyer rappel WhatsApp (${partner.lang.toUpperCase()})`}
                                      >
                                        WA ↗
                                      </a>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-amber-700 font-bold">
                                    Non attribué
                                  </span>
                                )}
                              </td>
                              <td className="py-2">
                                {u.missing.length === 0 ? (
                                  <span className="text-emerald-700 font-bold">
                                    ✓ prêt
                                  </span>
                                ) : (
                                  <span className="text-red-700 font-bold">
                                    {u.missing.join(" · ")}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
          {segment && (
            <button
              className="text-sm font-bold text-orange-800"
              onClick={() => open(null)}
            >
              {segment.label} · {data.analytics.dates.from || "Début"} →{" "}
              {data.analytics.dates.to} × Effacer le filtre
            </button>
          )}
          {/* Radar National des Réservations */}
          <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-black text-slate-900 tracking-tight">
                  Radar National des Dossiers ({radar?.value?.total ?? "…"})
                </h2>
                <p className="text-xs text-slate-500">
                  {segment
                    ? "Dossiers de la période sélectionnée"
                    : "Tous les dossiers, toutes périodes"}
                </p>
              </div>

              {/* Filters & Search */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Rechercher réf, client, email..."
                    value={searchQuery}
                    onChange={(e) => {
                      setPage(1);
                      setSearchQuery(e.target.value);
                    }}
                    className="h-9 pl-8 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#C9572C] w-56"
                  />
                  <Search
                    size={14}
                    className="absolute left-2.5 top-2.5 text-slate-400"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setPage(1);
                    setStatusFilter(e.target.value);
                  }}
                  className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#C9572C]"
                >
                  <option value="">Tous statuts</option>
                  {Object.entries(statuses).map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </select>

                <select
                  value={hubFilter}
                  onChange={(e) => {
                    setPage(1);
                    setHubFilter(e.target.value);
                  }}
                  className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#C9572C]"
                >
                  <option value="">Tous aéroports</option>
                  {data.hubs.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Dossier</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Véhicule & Hub</th>
                    <th className="py-3 px-4">Dates</th>
                    <th className="py-3 px-4">Financier</th>
                    <th className="py-3 px-4">Statut</th>
                    <th className="py-3 px-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {bookings.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-8 text-center text-slate-400 font-semibold"
                      >
                        {radar?.error ||
                          (!radar ? "Chargement…" : "Aucun dossier trouvé.")}
                      </td>
                    </tr>
                  ) : (
                    bookings.map((b) => (
                      <tr
                        key={b.ref}
                        className="hover:bg-slate-50/80 transition"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <a
                              href={`/admin/bookings/${encodeURIComponent(b.ref)}`}
                              className="font-mono font-bold text-[#C9572C] hover:underline"
                            >
                              {b.ref}
                            </a>
                            <a
                              href={`/booking/${b.ref}?t=${b.accessToken}`}
                              target="_blank"
                              title="Voir voucher client"
                              className="text-slate-400 hover:text-slate-700"
                            >
                              <ExternalLink size={11} />
                            </a>
                          </div>
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            {new Date(b.createdAt).toLocaleDateString("fr-FR")}
                          </span>
                          {b.source && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                              {b.source}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-bold text-slate-900 block">
                            {b.clientName}
                          </span>
                          <span className="text-[11px] text-slate-500 block">
                            {b.clientPhone}
                          </span>
                          {b.flightNumber && (
                            <span className="text-[10px] text-blue-600 font-mono font-bold">
                              Vol : {b.flightNumber}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-bold text-slate-800 block">
                            {b.vehicleName}
                          </span>
                          <span className="text-[11px] text-slate-500 capitalize">
                            {b.pickupHub}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px]">
                          <div>{b.pickupDate}</div>
                          <div className="text-slate-400">
                            → {b.returnDate} ({b.days}j)
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono">
                          <div className="font-bold text-slate-900">
                            {b.totalEur} €
                          </div>
                          <div className="text-[10px] text-emerald-600">
                            Acompte enregistré {b.acompteEur} €{" "}
                            {b.status === "confirmed" &&
                              "· Solde prévu " + b.balanceEur + " €"}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              b.status === "confirmed"
                                ? "bg-emerald-100 text-emerald-800"
                                : b.status === "checked_in"
                                  ? "bg-blue-100 text-blue-800"
                                  : b.status === "completed"
                                    ? "bg-slate-100 text-slate-700"
                                    : "bg-red-100 text-red-700"
                            }`}
                          >
                            {statuses[b.status] || b.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <a
                              href={`/booking/${b.ref}?t=${b.accessToken}`}
                              target="_blank"
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] transition inline-flex items-center gap-1"
                            >
                              <span>Voir Bon</span>
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                setAssigningBooking({
                                  ref: b.ref,
                                  clientName: b.clientName,
                                  clientPhone: b.clientPhone,
                                  clientEmail: b.clientEmail,
                                  flightNumber: b.flightNumber,
                                  vehicleName: b.vehicleName,
                                  pickupHub: b.pickupHub,
                                  hubName: b.hubName || b.pickupHub,
                                  airportCode: b.airportCode,
                                  meetingPointDetail: b.meetingPointDetail,
                                  pickupDate: b.pickupDate,
                                  pickupTime: b.pickupTime || "11:00",
                                  returnDate: b.returnDate,
                                  returnTime: b.returnTime || "11:00",
                                  days: b.days,
                                  balanceMad: b.balanceMad ?? Math.round(b.balanceEur * 11),
                                  balanceEur: b.balanceEur,
                                  hasZeroDeposit: Boolean(b.hasZeroDeposit),
                                  depositEur: b.depositEur ?? 300,
                                  assignedVendor: b.assignedVendor,
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition inline-flex items-center gap-1 cursor-pointer ${
                                b.assignedVendor
                                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                  : "bg-[#C9572C] hover:bg-[#b04923] text-white"
                              }`}
                              title="Attribuer cette réservation à un partenaire filtré sur ce hub"
                            >
                              <Send size={11} />
                              <span>
                                {b.assignedVendor
                                  ? `✓ ${(b.assignedVendor.name || "Partenaire").split(" ")[0]}`
                                  : "Attribuer"}
                              </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {radar?.value && radar.value.pages > 1 && (
            <div className="flex gap-4 justify-center text-sm">
              <button
                disabled={radar.value.page === 1}
                onClick={() => setPage(radar.value!.page - 1)}
              >
                ← Précédent
              </button>
              {radar.value.page} / {radar.value.pages}
              <button
                disabled={radar.value.page === radar.value.pages}
                onClick={() => setPage(radar.value!.page + 1)}
              >
                Suivant →
              </button>
            </div>
          )}
        </>
      )}
      {data && tab === "Offre" && (
        <>
          {/* Annuaire des Agences Loueurs */}
          <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-slate-900 tracking-tight">
                  Agences Loueurs Partenaires ({agencies.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Réseau de loueurs certifiés avec ICE, flotte déclarée et
                  Stop-Sell live.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Agence</th>
                    <th className="py-3 px-4">Hub Ville</th>
                    <th className="py-3 px-4">Gérant / Contact</th>
                    <th className="py-3 px-4">ICE / RC</th>
                    <th className="py-3 px-4">Flotte</th>
                    <th className="py-3 px-4">Statut</th>
                    <th className="py-3 px-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {agencies.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-slate-900 block">
                          {a.agencyName}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {a.id}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 capitalize font-semibold text-slate-800">
                        {a.cityHub}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold block">
                          {a.managerName}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {a.managerPhone}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          {a.managerEmail}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px]">
                        <div>ICE : {a.iceNumber}</div>
                        <div className="text-slate-400">{a.rcNumber}</div>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        {a.fleetCount} voitures
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            a.status === "active"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => toggleAgencyStatus(a.id, a.status)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-bold text-[11px] transition cursor-pointer"
                        >
                          {a.status === "active" ? "Suspendre" : "Activer"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {assigningBooking && (
        <AssignPartnerModal
          booking={assigningBooking}
          agencies={agencies}
          onClose={() => setAssigningBooking(null)}
          onAssigned={(msg) => {
            setActionMsg(msg);
            fetchData();
            setTimeout(() => setActionMsg(null), 6000);
          }}
        />
      )}
      {showManualModal && (
        <ManualBookingModal
          agencies={agencies}
          onClose={() => setShowManualModal(false)}
          onCreated={(msg) => {
            setActionMsg(msg);
            fetchData();
            setTimeout(() => setActionMsg(null), 6000);
          }}
        />
      )}
    </div>
  );
}
