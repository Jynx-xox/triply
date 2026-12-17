export const categories = [
  "Flights",
  "Accommodation",
  "Transport",
  "Food",
  "Activities",
  "Shopping",
  "Other",
];
export function precision(currency: string) {
  return (
    new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}
export function decimal(n: bigint | number, currency: string) {
  const digits = precision(currency);
  const value = BigInt(n);
  const text = (value < 0n ? -value : value)
    .toString()
    .padStart(digits + 1, "0");
  return (
    (value < 0n ? "-" : "") +
    (digits ? text.slice(0, -digits) + "." + text.slice(-digits) : text)
  );
}
export function converted(
  amount: number,
  currency: string,
  base: string,
  rate: string,
) {
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !/^\d{1,9}(\.\d{1,12})?$/.test(rate)
  )
    throw Error("Invalid amount or rate");
  const fraction = rate.split(".")[1] ?? "";
  const factor = BigInt(rate.replace(".", ""));
  const divisor = 10n ** BigInt(precision(currency) + fraction.length);
  if (
    !factor ||
    (currency === base && factor !== 10n ** BigInt(fraction.length))
  )
    throw Error("Invalid rate");
  return (
    (BigInt(amount) * factor * 10n ** BigInt(precision(base)) + divisor / 2n) /
    divisor
  );
}
export function weightsOf(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Invalid shares");
  const weights: Record<string, number> = {};
  for (const [id, v] of Object.entries(input)) {
    if (typeof v !== "number" || !Number.isSafeInteger(v) || v <= 0)
      throw Error("Invalid share");
    weights[id] = v;
  }
  return weights;
}
export function split(amount: bigint, weights: Record<string, number>) {
  const ids = Object.keys(weights).sort();
  const sum = Object.values(weights).reduce((a, w) => a + BigInt(w), 0n);
  if (!sum || amount < 0n) throw Error("Missing shares");
  const rows = ids.map((id) => {
    const product = amount * BigInt(weights[id]!);
    return { id, value: product / sum, remainder: product % sum };
  });
  // Stable sort preserves ascending traveler IDs for equal remainders.
  rows.sort((a, b) => Number(b.remainder - a.remainder));
  const extra = amount - rows.reduce((s, r) => s + r.value, 0n);
  return Object.fromEntries(
    rows.map((r, i) => [r.id, r.value + (BigInt(i) < extra ? 1n : 0n)]),
  );
}
type Entry = {
  amount_minor: number;
  currency: string;
  base_currency: string;
  rate: string;
  weights: unknown;
  payer: string;
  method: string;
  category: string;
  spent_on: string;
};
export function summarize(entries: Entry[]) {
  const net = new Map<string, bigint>(),
    spent = new Map<string, bigint>(),
    paid = new Map<string, bigint>(),
    daily = new Map<string, bigint>(),
    byCategory = new Map<string, bigint>();
  function add(map: Map<string, bigint>, id: string, n: bigint) {
    map.set(id, (map.get(id) ?? 0n) + n);
  }
  let total = 0n;
  for (const e of entries) {
    const value = converted(
      e.amount_minor,
      e.currency,
      e.base_currency,
      e.rate,
    );
    const expense = e.method !== "Settlement";
    add(net, e.payer, value);
    if (expense) {
      total += value;
      add(paid, e.payer, value);
      add(daily, e.spent_on, value);
      add(byCategory, e.category, value);
    }
    for (const [id, n] of Object.entries(split(value, weightsOf(e.weights)))) {
      add(net, id, -n);
      if (expense) add(spent, id, n);
    }
  }
  const parties = (sign: bigint) =>
    [...net.keys()]
      .sort()
      .map((id) => ({ id, left: net.get(id)! * sign }))
      .filter((p) => p.left > 0n)
      .sort((a, b) => Number(b.left - a.left));
  const debtors = parties(-1n),
    creditors = parties(1n);
  const payments: { from: string; to: string; value: bigint }[] = [];
  let i = 0;
  for (const d of debtors)
    while (d.left) {
      const c = creditors[i]!;
      const value = d.left < c.left ? d.left : c.left;
      payments.push({ from: d.id, to: c.id, value });
      d.left -= value;
      c.left -= value;
      if (!c.left) i++;
    }
  let running = 0n;
  const days = [...daily.keys()].sort().map((day) => {
    const value = daily.get(day)!;
    running += value;
    return { day, value, running };
  });
  return { total, net, spent, paid, byCategory, days, payments };
}
