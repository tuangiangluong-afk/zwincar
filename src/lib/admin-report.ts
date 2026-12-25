import type { BookingRecord } from "./booking-engine.ts";
import { moroccoToday } from "./ops-digest.ts";

const day = 86400000;
const shift = (date: string, n: number) =>
  new Date(Date.parse(date) + n * day).toISOString().slice(0, 10);
const valid = (v: string) =>
  /^(19|20)\d\d-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  shift(v, 0) === v;
export function period(params: URLSearchParams, today: string) {
  const range = params.get("range") || "30";
  if (range === "all")
    return { from: "", to: today, previousFrom: "", previousTo: "" };
  const to = range === "custom" ? params.get("to") || "" : today;
  const from =
    range === "custom"
      ? params.get("from") || ""
      : ["7", "30", "90"].includes(range)
        ? shift(today, 1 - Number(range))
        : "";
  if (!valid(from) || !valid(to) || from > to || to > today) return null;
  return {
    from,
    to,
    previousFrom: shift(from, -1 - (Date.parse(to) - Date.parse(from)) / day),
    previousTo: shift(from, -1),
  };
}
const live = new Set(["confirmed", "checked_in", "checked_out", "completed"]);
export const simulated = (b: BookingRecord) =>
  b.events?.some((e) => e.type === "payment_simulated") ?? false;
export const source = (b: BookingRecord) =>
  b.attribution?.source?.trim() || "Non attribuée";
const groups = {
  hub: (b: BookingRecord) => b.rental.pickupHub,
  model: (b: BookingRecord) => b.rental.vehicleName,
  source,
  campaign: (b: BookingRecord) =>
    [
      source(b),
      b.attribution?.utmMedium || "—",
      b.attribution?.utmCampaign || "Sans campagne",
    ].join(" · "),
};
type Dimension = keyof typeof groups;
const dimensions = Object.keys(groups) as Dimension[];
const ratio = (a: number, b: number) =>
  b ? Math.round((a / b) * 10) / 10 : null;
function measure(rows: BookingRecord[]) {
  const paid = rows.filter((b) => live.has(b.status) && b.paidEur > 0);
  const gmv = paid.reduce((n, b) => n + b.quote.totalEur, 0);
  const deposits = paid.reduce((n, b) => n + Math.max(0, b.paidEur - (b.partnerOwedEur ?? 0)), 0);
  const delays = paid
    .map(
      (b) =>
        (Date.parse(b.rental.pickupDate) -
          Date.parse(moroccoToday(new Date(b.createdAt)))) /
        day,
    )
    .filter((n) => Number.isFinite(n) && n >= 0);
  return {
    count: rows.length,
    paid: paid.length,
    gmv,
    deposits,
    conversion: ratio(paid.length * 100, rows.length),
    basket: ratio(gmv, paid.length),
    averageDeposit: ratio(deposits, paid.length),
    days: ratio(
      paid.reduce((n, b) => n + b.rental.days, 0),
      paid.length,
    ),
    delay: ratio(
      delays.reduce((a, b) => a + b, 0),
      delays.length,
    ),
    zero: ratio(
      100 * paid.filter((b) => b.quote.hasZeroDeposit).length,
      paid.length,
    ),
    pending: rows.filter((b) => b.status === "awaiting_payment").length,
    expired: rows.filter((b) => b.status === "expired").length,
    cancelled: rows.filter((b) => b.status === "cancelled").length,
    noShow: rows.filter((b) => b.status === "no_show").length,
    unknown: rows.filter((b) => !b.attribution?.source?.trim()).length,
    inconsistent: rows.filter((b) => live.has(b.status) && !(b.paidEur > 0))
      .length,
  };
}
export function report(
  records: BookingRecord[],
  dates: NonNullable<ReturnType<typeof period>>,
  now: Date,
) {
  const current: BookingRecord[] = [],
    previous: BookingRecord[] = [];
  const today = moroccoToday(now),
    end = shift(today, 29);
  let balanceMad = 0,
    balanceEur = 0,
    pickups = 0,
    invalid = 0,
    demos = 0;
  const daily = new Map<string, number>();
  for (const b of records) {
    if (simulated(b)) {
      demos++;
      continue;
    }
    if (
      b.status === "confirmed" &&
      b.paidEur > 0 &&
      b.rental.pickupDate >= today &&
      b.rental.pickupDate <= end
    ) {
      balanceMad += b.quote.balanceMad;
      balanceEur += b.quote.balanceEur;
      pickups++;
    }
    const time = Date.parse(b.createdAt);
    if (!Number.isFinite(time) || time > now.getTime()) {
      invalid++;
      continue;
    }
    const d = moroccoToday(new Date(time));
    if (d >= dates.from && d <= dates.to) {
      current.push(b);
      if (live.has(b.status) && b.paidEur > 0)
        daily.set(d, (daily.get(d) || 0) + 1);
    } else if (d >= dates.previousFrom && d <= dates.previousTo)
      previous.push(b);
  }
  function rank(key: Dimension) {
    const map = new Map<string, BookingRecord[]>();
    for (const b of current) {
      const label = groups[key](b);
      if (!map.has(label)) map.set(label, []);
      map.get(label)!.push(b);
    }
    return [...map]
      .map(([label, rows]) => {
        const { count, paid, gmv, deposits, conversion, pending } =
          measure(rows);
        return { label, count, paid, gmv, deposits, conversion, pending };
      })
      .sort(
        (a, b) =>
          b.paid - a.paid ||
          b.count - a.count ||
          a.label.localeCompare(b.label),
      );
  }
  const trend = [];
  for (let i = 13; i >= 0; i--) {
    const date = shift(dates.to, -i);
    if (date >= dates.from) trend.push({ date, value: daily.get(date) || 0 });
  }
  return {
    dates,
    summary: measure(current),
    previous: dates.from ? measure(previous) : null,
    trend,
    invalid,
    demos,
    forecast: { balanceMad, balanceEur, pickups },
    hub: rank("hub"),
    model: rank("model"),
    source: rank("source"),
    campaign: rank("campaign"),
  };
}
export type Report = ReturnType<typeof report>;

export function radar(
  records: BookingRecord[],
  params: URLSearchParams,
  dates: Report["dates"],
) {
  const search = params.get("q")?.trim().toLowerCase(),
    status = params.get("status"),
    hub = params.get("hub");
  const dimension = dimensions.find((k) => k === params.get("dimension"));
  const filtered = records
    .filter((b) => {
      if (dimension) {
        if (simulated(b)) return false;
        if (
          groups[dimension](b) !== params.get("label") ||
          !Number.isFinite(Date.parse(b.createdAt))
        )
          return false;
        const d = moroccoToday(new Date(b.createdAt));
        if (
          d < dates.from ||
          d > dates.to ||
          Date.parse(b.createdAt) > Date.now()
        )
          return false;
      }
      return (
        (!hub || hub === b.rental.pickupHub) &&
        (!status || b.status === status) &&
        (!search ||
          [b.ref, b.client.fullName, b.client.email, b.client.phone].some((v) =>
            v?.toLowerCase().includes(search),
          ))
      );
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const pages = Math.max(1, Math.ceil(filtered.length / 40));
  const page = Math.min(
    pages,
    Math.max(1, parseInt(params.get("page") || "1", 10) || 1),
  );
  return {
    page,
    pages,
    total: filtered.length,
    rows: filtered.slice((page - 1) * 40, page * 40),
  };
}
