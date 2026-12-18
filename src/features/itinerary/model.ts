import type { Tables } from "@/server/supabase/database.types";
export type Activity = Tables<"activities"> & {
  reservations?: { id: string; name: string }[];
};
export const categories = [
  "General",
  "Attraction",
  "Restaurant",
  "Transportation",
  "Accommodation",
  "Shopping",
] as const;
export type Schedule = Pick<
  Tables<"trips">,
  "id" | "time_zone" | "start_date" | "end_date" | "currency" | "revision"
>;

export function addDays(day: string, count: number) {
  return new Date(Date.parse(day) + count * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function dayIndex(first: string, day: string) {
  return (Date.parse(day) - Date.parse(first)) / 86400000;
}
export function label(day: string, month = false) {
  return new Intl.DateTimeFormat(
    "en-US",
    month
      ? { month: "long", year: "numeric", timeZone: "UTC" }
      : { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" },
  ).format(new Date(day));
}

export function conflicts(rows: Activity[]) {
  const ids = new Set<string>();
  let longest: Activity | undefined;
  const sorted = rows
    .filter((a) => a.starts_at)
    .sort((a, b) => Date.parse(a.starts_at!) - Date.parse(b.starts_at!));
  for (const item of sorted) {
    const start = Date.parse(item.starts_at!);
    const until = longest?.ends_at ? Date.parse(longest.ends_at) : -Infinity;
    if (longest && (start < until || longest.starts_at === item.starts_at)) {
      ids.add(item.id);
      ids.add(longest.id);
    }
    if (
      !longest ||
      start >= until ||
      (item.ends_at && Date.parse(item.ends_at) > until)
    )
      longest = item;
  }
  return ids;
}

export function timeText(
  item: Pick<
    Activity,
    "day" | "start_time" | "end_time" | "ends_at" | "duration_minutes"
  >,
  zone: string,
) {
  const start = item.start_time?.slice(0, 5);
  if (!start)
    return item.duration_minutes ? item.duration_minutes + " min" : "Any time";
  if (item.ends_at) {
    const finish = new Date(item.ends_at);
    const end = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(finish);
    const day = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(
      finish,
    );
    const offset = item.day ? dayIndex(item.day, day) : 0;
    return start + " – " + end + (offset ? " (+" + offset + "d)" : "");
  }
  return (
    start +
    (item.end_time
      ? " – " + item.end_time.slice(0, 5)
      : item.duration_minutes
        ? " · " + item.duration_minutes + " min"
        : "")
  );
}
export function mapLink(
  a: Pick<Activity, "latitude" | "longitude" | "address">,
) {
  if (a.latitude !== null && a.longitude !== null)
    return `https://www.openstreetmap.org/?mlat=${a.latitude}&mlon=${a.longitude}#map=16/${a.latitude}/${a.longitude}`;
  return a.address
    ? "https://www.openstreetmap.org/search?query=" +
        encodeURIComponent(a.address)
    : null;
}
export function webLink(value: string) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
