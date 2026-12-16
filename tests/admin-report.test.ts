import test from "node:test";
import assert from "node:assert/strict";
import type { BookingRecord } from "../src/lib/booking-engine.ts";
import { report, period, radar } from "../src/lib/admin-report.ts";
import { moroccoToday } from "../src/lib/ops-digest.ts";
import { collectOverviewPages } from "../src/lib/booking-store.ts";
const now = new Date("2026-07-07T12:00Z");
const dates = period(new URLSearchParams("range=7"), "2026-07-07")!;
function row(
  status: BookingRecord["status"] = "confirmed",
  createdAt = "2026-07-01T10:00Z",
) {
  return {
    ref: "ABC",
    createdAt,
    status,
    paidEur: 20,
    rental: {
      days: 3,
      pickupDate: "2026-07-08",
      pickupHub: "fes",
      vehicleName: "Clio",
    },
    quote: {
      totalEur: 100,
      balanceEur: 80,
      balanceMad: 880,
      hasZeroDeposit: true,
    },
    client: { fullName: "Exemple" },
  } as BookingRecord;
}
test("L’historique dépasse 500 même avec un plafond intermédiaire", async () => {
  const rows = Array.from({ length: 1051 }, (_, i) => ({
    ref: String(i + 1),
    payload: row(),
  }));
  const items = await collectOverviewPages(async (cursor) =>
    rows.slice(Number(cursor || 0), Number(cursor || 0) + 137),
  );
  assert.equal(report(items, dates, now).summary.gmv, 105100);
  await assert.rejects(
    collectOverviewPages(async () => rows.slice(0, 1)),
    /bloquée/,
  );
});
test("La conversion exclut annulés, absents, expirés et dossiers sans paiement", () => {
  const r = report(
    [
      row(),
      row("cancelled"),
      row("no_show"),
      row("expired"),
      row("awaiting_payment"),
      { ...row(), paidEur: 0 },
      row("checked_in"),
      row("checked_out"),
      row("completed"),
    ],
    dates,
    now,
  );
  assert.equal(r.summary.conversion, 44.4);
  assert.equal(r.summary.gmv, 400);
  assert.equal(r.summary.deposits, 80);
  assert.equal(r.summary.inconsistent, 1);
  assert.equal(r.summary.delay, 7);
  assert.deepEqual(r.forecast, { balanceMad: 880, balanceEur: 80, pickups: 1 });
});
test("Comparatif inclusif, heure marocaine, dates futures et invalides", () => {
  assert.equal(moroccoToday(new Date("2026-03-01T23:30Z")), "2026-03-01");
  assert.equal(dates.previousFrom, "2026-06-24");
  const r = report(
    [
      "2026-06-23T23:00Z",
      "2026-06-30T22:59Z",
      "2026-06-30T23:00Z",
      "2026-07-07T13:00Z",
      "bad",
    ].map((d) => row("confirmed", d)),
    dates,
    now,
  );
  assert.equal(r.previous?.paid, 2);
  assert.equal(r.summary.paid, 1);
  assert.equal(r.invalid, 2);
  assert.equal(r.trend.length, 7);
  assert.equal(r.trend[0].value, 1);
});
test("Les périodes invalides sont refusées et les dénominateurs vides restent absents", () => {
  for (const q of [
    "range=custom&from=2026-02-30&to=2026-04-01",
    "range=custom&from=2026-04-01&to=2026-03-01",
    "range=custom&from=2026-04-01&to=2027-01-01",
    "range=12",
  ])
    assert.equal(period(new URLSearchParams(q), "2026-07-07"), null);
  const r = report(
    [],
    period(new URLSearchParams("range=all"), "2026-07-07")!,
    now,
  );
  assert.equal(r.previous, null);
  assert.equal(r.summary.conversion, null);
  assert.equal(r.summary.basket, null);
});
test("Le détail par campagne respecte la période et la pagination", () => {
  const paid = {
    ...row(),
    attribution: { source: "Direct", utmCampaign: "été" },
  };
  const rows = [
    ...Array(41).fill(paid),
    row("awaiting_payment"),
    { ...paid, createdAt: "2026-05-01" },
  ];
  const r = report(rows, dates, now);
  assert.equal(r.source[1].label, "Non attribuée");
  assert.equal(r.source[1].conversion, 0);
  const q = new URLSearchParams({
    dimension: "campaign",
    label: r.campaign[0].label,
    page: "2",
    q: "exem",
  });
  const list = radar(rows, q, dates);
  assert.equal(list.total, 41);
  assert.equal(list.rows.length, 1);
});

test("Les paiements simulés ne gonflent ni le volume ni les soldes prévus", () => {
  const demo: BookingRecord = {
    ...row(),
    events: [
      { type: "payment_simulated", actor: "system", at: now.toISOString() },
    ],
  };
  const r = report([demo], dates, now);
  assert.equal(r.demos, 1);
  assert.equal(r.summary.count, 0);
  assert.equal(r.forecast.balanceEur, 0);
});
