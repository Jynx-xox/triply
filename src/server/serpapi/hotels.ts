import { createHash } from "node:crypto";

function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
export function stayCriteria(v: unknown) {
  if (!object(v)) return null;
  const { q, check_in_date, check_out_date, currency, adults, engine } = v;
  if (
    engine !== "google_hotels" ||
    typeof q !== "string" ||
    !q.trim() ||
    q.length > 120 ||
    typeof check_in_date !== "string" ||
    typeof check_out_date !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(check_in_date) ||
    !/^\d{4}-\d\d-\d\d$/.test(check_out_date) ||
    check_out_date <= check_in_date ||
    typeof currency !== "string" ||
    !Intl.supportedValuesOf("currency").includes(currency) ||
    typeof adults !== "string" ||
    !/^[1-6]$/.test(adults)
  )
    return null;
  return {
    engine: "google_hotels",
    q,
    check_in_date,
    check_out_date,
    currency,
    adults,
  };
}
export type Offer = {
  key: string;
  name: string;
  amount: number;
  rating: number | null;
};
export function savedOffers(value: unknown): Offer[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (o): o is Offer =>
      object(o) &&
      typeof o.name === "string" &&
      typeof o.key === "string" &&
      typeof o.amount === "number" &&
      (o.rating == null || typeof o.rating === "number"),
  );
}
export function parseHotels(
  raw: unknown,
  c: NonNullable<ReturnType<typeof stayCriteria>>,
  minor: (value: string, currency: string) => number | null,
) {
  if (
    !object(raw) ||
    raw.error ||
    !object(raw.search_metadata) ||
    raw.search_metadata.status !== "Success" ||
    !object(raw.search_parameters)
  )
    return null;
  const params = raw.search_parameters;
  if (
    Object.entries(c).some(
      ([key, value]) =>
        String(params[key] ?? (key === "adults" ? 2 : "")) !== value,
    ) ||
    Number(params.children ?? 0) !== 0
  )
    return null;
  const rows: unknown[] = Array.isArray(raw.properties)
    ? raw.properties
    : [raw];
  const properties = new Map<string, Offer>();
  for (const row of rows) {
    if (
      !object(row) ||
      typeof row.name !== "string" ||
      !row.name.trim() ||
      row.name.length > 240 ||
      typeof row.property_token !== "string" ||
      !row.property_token ||
      !object(row.total_rate)
    )
      continue;
    // Compare only explicit, tax-inclusive, entire-stay quotes. Never extrapolate nightly prices.
    const total = row.total_rate.extracted_after_taxes_fees;
    if (typeof total !== "number" || !Number.isFinite(total) || total <= 0)
      continue;
    const amount = minor(String(total), c.currency);
    if (!amount || !Number.isSafeInteger(amount)) continue;
    const key = createHash("sha256").update(row.property_token).digest("hex");
    const rating =
      typeof row.overall_rating === "number" &&
      row.overall_rating >= 0 &&
      row.overall_rating <= 5
        ? row.overall_rating
        : null;
    if ((properties.get(key)?.amount ?? Infinity) > amount)
      properties.set(key, { key, name: row.name, amount, rating });
  }
  const details = [...properties.values()]
    .sort((a, b) => a.amount - b.amount)
    .slice(0, 50);
  return details[0]
    ? { amount: details[0].amount, currency: c.currency, details }
    : null;
}
