import "server-only";
import { cache } from "react";
import { requireAccount } from "./session";
import { requireTrip } from "./trips";
import { stayCriteria, savedOffers } from "./serpapi/hotels";
import type { Tables } from "./supabase/database.types";

export const stayDrops = cache(async () => {
  const { client } = await requireAccount();
  const { data } = await client.rpc("stay_drops");
  return data ?? [];
});
export async function stays(id: string) {
  await requireTrip(id);
  const { client } = await requireAccount();
  const { data, error } = await client
    .from("stay_searches")
    .select("*,stay_watches(*,stay_follows(read_at))")
    .eq("trip_id", id)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Accommodation unavailable");
  const history = new Map<string, Tables<"stay_prices">[]>();
  for (let offset = 0; data.length; offset += 200) {
    const page = await client
      .from("stay_prices")
      .select("*,stay_watches!inner(stay_searches!inner(trip_id))")
      .eq("stay_watches.stay_searches.trip_id", id)
      .order("observed_at")
      .order("watch_id")
      .range(offset, offset + 199);
    if (page.error) throw new Error("Stay history unavailable");
    for (const price of page.data) {
      const list = history.get(price.watch_id) ?? [];
      list.push(price);
      history.set(price.watch_id, list);
    }
    if (page.data.length < 200) break;
  }
  return data.map((s) => {
    const c = stayCriteria(s.criteria);
    if (!c) throw new Error("Invalid stay search");
    const offers = savedOffers(s.offers);
    const watches = s.stay_watches.map((w) => ({
      ...w,
      prices: history.get(w.id) ?? [],
      offer: w.property ? offers.find((o) => o.key === w.property) : offers[0],
    }));
    return {
      ...s,
      c,
      offers,
      watches: watches.sort(
        (a, b) => Number(!!a.property) - Number(!!b.property),
      ),
    };
  });
}
export type Stay = Awaited<ReturnType<typeof stays>>[number];

export function staleStay(s: Stay, active: boolean, now: number) {
  return (
    !active ||
    !!s.last_issue ||
    Date.parse(s.next_check) <= now ||
    !s.checked_at ||
    now - Date.parse(s.checked_at) >= 86400000
  );
}
