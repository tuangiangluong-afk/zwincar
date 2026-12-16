import { useState } from "react";
import type { Report } from "@/lib/admin-report";

export type Segment = {
  dimension: "source" | "campaign" | "hub" | "model";
  label: string;
};
const fmt = (n: number | null, suffix = "") =>
  n === null
    ? "—"
    : n.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + suffix;
const short = (day: string) => day.split("-").reverse().join("/");
const panel = "rounded-2xl bg-white border border-slate-200 p-4";
const metrics = [
  ["paid", "Réservations payées", ""],
  ["gmv", "Volume réservé", " €"],
  ["deposits", "Acomptes bruts", " €"],
  ["conversion", "Dossiers convertis", " %"],
] as const;

function Costs({ row }: { row: Report["source"][number] }) {
  const [cost, setCost] = useState("");
  const amount = Number(cost);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <input
        type="number"
        min="0"
        step="0.01"
        aria-label={"Budget publicitaire en euros pour " + row.label}
        placeholder="Budget €"
        value={cost}
        onChange={(e) => setCost(e.target.value)}
        className="w-24 rounded border p-2"
      />
      {cost && amount >= 0 && Number.isFinite(amount) && (
        <span>
          Coût / résa {fmt(row.paid ? amount / row.paid : null, " €")} ·
          Acomptes après pub {fmt(row.deposits - amount, " €")}
        </span>
      )}
    </div>
  );
}

export default function Performance({
  report: r,
  tab,
  open,
}: {
  report: Report;
  tab: string;
  open: (s: Segment) => void;
}) {
  const s = r.summary,
    p = r.previous;
  const [visits, setVisits] = useState("");
  const [searches, setSearches] = useState("");
  const [sort, setSort] = useState<"paid" | "gmv" | "count" | "pending">(
    "paid",
  );
  const peak = Math.max(1, ...r.trend.map((d) => d.value));
  const acquisition = tab === "Acquisition";
  const dimensions: Segment["dimension"][] = acquisition
    ? ["source", "campaign"]
    : ["hub", "model"];
  const labels = {
    source: "Source",
    campaign: "Source · support · campagne",
    hub: "Aéroport",
    model: "Modèle",
  };
  return (
    <div className="space-y-4 text-slate-900">
      <div className="text-xs text-slate-600">
        Dossiers créés au Maroc ·{" "}
        {r.dates.from
          ? short(r.dates.from) + " – "
          : "Depuis le début jusqu’au "}
        {short(r.dates.to)}
        {p &&
          " · Comparaison du " +
            short(r.dates.previousFrom) +
            " au " +
            short(r.dates.previousTo)}{" "}
        · Statuts actuels, journée en cours incluse si sélectionnée.
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {metrics.map(([key, title, unit]) => {
          const value = s[key],
            before = p?.[key];
          const delta = value != null && before != null ? value - before : null;
          return (
            <div className={panel} key={key}>
              <div className="text-xs font-semibold text-slate-600">
                {title}
              </div>
              <div className="text-xl sm:text-2xl font-black tabular-nums my-1 break-words">
                {fmt(value, unit)}
              </div>
              {p && (
                <span
                  className={
                    "text-xs " +
                    (delta === null || !delta
                      ? "text-slate-500"
                      : delta > 0
                        ? "text-emerald-700"
                        : "text-orange-800")
                  }
                >
                  {delta === null
                    ? "Sans comparaison"
                    : (delta > 0 ? "+" : "") +
                      fmt(delta, key === "conversion" ? " pts" : unit) +
                      " vs période préc."}
                </span>
              )}
            </div>
          );
        })}
        <p className="col-span-full text-xs text-slate-500">
          Payées = confirmées, en cours ou terminées avec acompte enregistré,
          hors annulations et absences. Conversion sur {s.count} dossiers créés.
          Acomptes avant frais et coûts.
        </p>
      </div>
      {tab === "Vue générale" ? (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className={panel}>
              <h2 className="font-bold text-sm">
                Réservations payées par date de création
              </h2>
              <div className="flex items-end gap-1 h-36 mt-4">
                {r.trend.map((d) => (
                  <div
                    key={d.date}
                    title={short(d.date)}
                    className="flex flex-1 flex-col items-center justify-end h-full text-[10px] tabular-nums"
                  >
                    {d.value}
                    <div
                      style={{ height: Math.max(1, (d.value / peak) * 90) }}
                      className={
                        "w-full max-w-8 rounded-t " +
                        (d.value ? "bg-[#C9572C]" : "bg-slate-200")
                      }
                    />
                    {d.date.slice(-2)}
                  </div>
                ))}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {short(r.trend[0].date)} – {short(r.dates.to)}
              </div>
            </section>
            <section className={panel}>
              <h2 className="font-bold text-sm mb-3">
                Profil des locations payées
              </h2>
              {Object.entries({
                "Panier moyen": fmt(s.basket, " €"),
                "Acompte moyen": fmt(s.averageDeposit, " €"),
                "Durée moyenne": fmt(s.days, " j"),
                "Délai avant départ": fmt(s.delay, " j"),
                "Franchise zéro": fmt(s.zero, " %"),
              }).map(([k, v]) => (
                <div key={k} className="flex justify-between py-1 text-sm">
                  <span>{k}</span>
                  <b>{v}</b>
                </div>
              ))}
            </section>
          </div>
          <section className={panel + " text-sm space-y-2"}>
            <h2 className="font-bold">Suivi des dossiers</h2>
            <p>
              {s.pending} en attente de paiement · {s.expired} expirés ·{" "}
              {s.cancelled} annulés · {s.noShow} absences
            </p>
            {p &&
              p.conversion !== null &&
              s.conversion !== null &&
              p.conversion > s.conversion && (
                <p className="text-orange-800">
                  Conversion en baisse de{" "}
                  {fmt(p.conversion - s.conversion, " points")} sur {s.count}{" "}
                  dossiers contre {p.count} précédemment.
                </p>
              )}
            {s.inconsistent > 0 && (
              <p className="text-red-700">
                {s.inconsistent} dossiers validés sans acompte enregistré,
                exclus du volume.
              </p>
            )}
            {r.demos > 0 && (
              <p>{r.demos} dossiers de simulation exclus sur l’historique.</p>
            )}
            {r.invalid > 0 && (
              <p className="text-red-700">
                {r.invalid} dates invalides ou futures exclues sur l’historique.
              </p>
            )}
            {s.unknown > 0 && (
              <p>{s.unknown} dossiers sans source identifiée.</p>
            )}
          </section>
        </>
      ) : (
        <>
          {acquisition && (
            <section className={panel + " text-xs space-y-3"}>
              <h2 className="text-sm font-bold">Parcours d’achat</h2>
              <div className="flex flex-wrap items-center gap-3">
                {(
                  [
                    ["Sessions", visits, setVisits],
                    ["Sessions avec recherche", searches, setSearches],
                  ] as const
                ).map(([label, v, set]) => (
                  <label key={label}>
                    {label}{" "}
                    <input
                      className="w-24 border rounded p-2"
                      placeholder="GA4"
                      type="number"
                      min="0"
                      value={v}
                      onChange={(e) => set(e.target.value)}
                    />
                  </label>
                ))}
                <b>
                  {s.count} dossiers → {s.paid} payés
                </b>
              </div>
              {Number(visits) > 0 &&
                (Number(searches) > Number(visits) || Number(searches) < 0 ? (
                  <p role="alert">Vérifiez les volumes de sessions.</p>
                ) : (
                  <p>
                    Réservations / sessions{" "}
                    {fmt((s.paid * 100) / Number(visits), " %")} · Sessions avec
                    recherche{" "}
                    {fmt(
                      searches
                        ? (Number(searches) * 100) / Number(visits)
                        : null,
                      " %",
                    )}
                  </p>
                ))}
              <p>
                {s.pending} paiements en attente · {s.expired} dossiers expirés
                ({fmt(s.count ? (s.expired * 100) / s.count : null, " %")}) ·{" "}
                {s.unknown} sources inconnues
              </p>
              <p className="text-slate-600">
                Saisissez les sessions GA4 et dépenses de la même période pour
                simuler les ratios. Valeurs temporaires, sans rapprochement
                individuel ni déduction des frais Stripe. Les deux tableaux se
                recoupent.
              </p>
            </section>
          )}
          <label className="block text-xs">
            Trier par{" "}
            <select
              className="border rounded p-2"
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
            >
              <option value="paid">Payées</option>
              <option value="count">Demandes</option>
              <option value="gmv">Volume réservé</option>
              <option value="pending">En attente</option>
            </select>
          </label>
          {dimensions.map((key) => {
            const rows = [...r[key]].sort((a, b) => b[sort] - a[sort]);
            const max = Math.max(1, ...rows.map((v) => v.paid));
            return (
              <section className={panel} key={key}>
                <h2 className="text-sm font-bold">{labels[key]}</h2>
                <p className="text-xs text-slate-500 my-2">
                  Barres par nombre de réservations payées · Cliquez sur une
                  ligne pour voir les dossiers.
                </p>
                {!rows.length && (
                  <p className="text-sm">Aucun dossier sur cette période.</p>
                )}
                <div className="max-h-96 overflow-auto divide-y divide-slate-100">
                  {rows.map((row) => (
                    <div key={row.label} className="py-2 space-y-2">
                      <button
                        className="block w-full text-left hover:bg-slate-50 p-1"
                        onClick={() =>
                          open({ dimension: key, label: row.label })
                        }
                      >
                        <span className="flex flex-wrap justify-between gap-2 text-xs">
                          <b className="break-all capitalize">{row.label}</b>
                          <span className="tabular-nums">
                            {row.paid}/{row.count} payées ·{" "}
                            {fmt(row.conversion, " %")} · {row.pending} en
                            attente · Volume {fmt(row.gmv, " €")} · Acomptes{" "}
                            {fmt(row.deposits, " €")}
                          </span>
                        </span>
                        <span className="block bg-slate-100 mt-2 rounded">
                          <span
                            className="block bg-[#C9572C] h-1 rounded"
                            style={{ width: (row.paid / max) * 100 + "%" }}
                          />
                        </span>
                      </button>
                      {acquisition && <Costs row={row} />}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
