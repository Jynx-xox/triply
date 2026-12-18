import type { Criteria } from "../../features/flights/model";

function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
function integer(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}
export function allowance(raw: unknown) {
  if (
    !object(raw) ||
    raw.account_status !== "Active" ||
    raw.plan_monthly_price !== 0 ||
    (raw.extra_credits !== undefined && raw.extra_credits !== 0) ||
    (raw.plan_name === undefined && raw.plan_id === undefined) ||
    ![raw.plan_name, raw.plan_id]
      .filter((x) => x !== undefined)
      .every((x) => typeof x === "string" && /^free([ _-]plan)?$/i.test(x)) ||
    !integer(raw.searches_per_month) ||
    raw.searches_per_month > 250 ||
    !integer(raw.plan_searches_left) ||
    raw.plan_searches_left > raw.searches_per_month ||
    !integer(raw.this_hour_searches) ||
    !integer(raw.account_rate_limit_per_hour) ||
    typeof raw.plan_renewal_date !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(raw.plan_renewal_date) ||
    !Number.isFinite(Date.parse(raw.plan_renewal_date)) ||
    new Date(raw.plan_renewal_date).toISOString().slice(0, 10) !==
      raw.plan_renewal_date
  )
    return null;
  return {
    period_end: raw.plan_renewal_date,
    searches_left: raw.plan_searches_left,
    hour_left:
      Math.min(50, raw.account_rate_limit_per_hour) - raw.this_hour_searches,
  };
}
function shortText(v: unknown) {
  return typeof v === "string" && v.length <= 120 ? v : null;
}
export function parseFare(
  raw: unknown,
  c: Criteria,
  toMinor: (value: string, currency: string) => number | null,
) {
  if (
    !object(raw) ||
    raw.error ||
    !object(raw.search_metadata) ||
    raw.search_metadata.status !== "Success" ||
    !object(raw.search_parameters)
  )
    return null;
  const p = raw.search_parameters;
  if (
    p.engine !== "google_flights" ||
    p.currency !== c.currency ||
    p.departure_id !== c.departure_id ||
    p.arrival_id !== c.arrival_id ||
    p.outbound_date !== c.outbound_date ||
    (p.return_date ?? "") !== (c.return_date ?? "") ||
    String(p.adults ?? 1) !== c.adults ||
    String(p.travel_class ?? 1) !== c.travel_class ||
    String(p.type ?? 1) !== (c.return_date ? "1" : "2") ||
    String(p.stops ?? 0) !== c.stops ||
    String(p.include_airlines ?? "")
      .split(",")
      .sort()
      .join(",") !== c.include_airlines
  )
    return null;
  const offers: unknown[] = [raw.best_flights, raw.other_flights].flatMap(
    (v) => (Array.isArray(v) ? v : []),
  );
  const results = offers.flatMap((offer) => {
    if (
      !object(offer) ||
      typeof offer.price !== "number" ||
      !(offer.price > 0) ||
      !Array.isArray(offer.flights) ||
      !offer.flights.length
    )
      return [];
    const segments: unknown[] = offer.flights;
    if (!segments.every(object)) return [];
    const from = segments[0]?.departure_airport,
      to = segments.at(-1)?.arrival_airport;
    if (
      !object(from) ||
      !object(to) ||
      from.id !== c.departure_id ||
      to.id !== c.arrival_id ||
      (c.stops !== "0" && segments.length > Number(c.stops))
    )
      return [];
    if (
      offer.type &&
      shortText(offer.type)?.toLowerCase().replace("-", " ") !==
        (c.return_date ? "round trip" : "one way")
    )
      return [];
    const amount = toMinor(String(offer.price), c.currency);
    if (!amount || amount <= 0) return [];
    return [
      {
        amount,
        currency: c.currency,
        details: {
          airlines: [
            ...new Set(
              segments.map((f) => shortText(f.airline)).filter(Boolean),
            ),
          ].join(", "),
          duration: integer(offer.total_duration) ? offer.total_duration : null,
          stops: segments.length - 1,
          departure: shortText(from.time),
          arrival: shortText(to.time),
        },
      },
    ];
  });
  return results.sort((a, b) => a.amount - b.amount)[0] ?? null;
}
