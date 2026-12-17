import type { Tables } from "@/server/supabase/database.types";

export type Trip = Omit<Tables<"trips">, "owner_id" | "cover" | "created_at">;
export const themes = [
  { name: "Lagoon", sky: "#c0ebe5", hills: "#54ada6", land: "#136762" },
  { name: "Alpine", sky: "#dfeac7", hills: "#94b78c", land: "#386347" },
  { name: "Dusk", sky: "#fce0ae", hills: "#e9ac62", land: "#995336" },
  { name: "Clay", sky: "#fcd4bd", hills: "#dc8a73", land: "#993f32" },
  { name: "Indigo", sky: "#cbdcfb", hills: "#839ed7", land: "#384f92" },
  { name: "Rose", sky: "#f5d7ee", hills: "#c68cb4", land: "#854169" },
];

export function phase(
  trip: Pick<Trip, "archived_at" | "time_zone" | "start_date" | "end_date">,
  now = new Date(),
) {
  if (trip.archived_at) return "Archived";
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: trip.time_zone,
  }).format(now);
  if (today < trip.start_date) return "Upcoming";
  return today > trip.end_date ? "Past" : "Ongoing";
}

export function dates({
  start_date,
  end_date,
}: Pick<Trip, "start_date" | "end_date">) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).formatRange(new Date(start_date), new Date(end_date));
}

export function digits(currency: string) {
  return (
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

export function amount(minor: number | null, currency: string) {
  if (minor === null) return "";
  return (minor / 10 ** digits(currency)).toFixed(digits(currency));
}

export function minorUnits(value: string, currency: string) {
  if (!value) return null;
  const precision = digits(currency);
  const [whole, fraction = ""] = value.split(".");
  if (!whole || !/^\d+(\.\d+)?$/.test(value) || fraction.length > precision)
    return NaN;
  const minor = Number(whole + fraction.padEnd(precision, "0"));
  return minor <= 999999999999999 ? minor : NaN;
}

export function locations(trip: Trip) {
  return [trip.destination, ...trip.stops];
}
