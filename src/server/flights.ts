import "server-only";
import { cache } from "react";
import { requireAccount } from "./session";
import { requireTrip } from "./trips";
import type { Tables } from "./supabase/database.types";

export const drops = cache(async () => {
  const { client } = await requireAccount();
  const { data } = await client.rpc("flight_drops");
  return data ?? [];
});

export async function trackers(id: string) {
  await requireTrip(id);
  const { client } = await requireAccount();
  const { data, error } = await client
    .from("flight_trackers")
    .select("*,flight_follows(read_at)")
    .eq("trip_id", id)
    .order("created_at");
  if (error) throw new Error("Trackers unavailable");
  const results = data.map((watch) => ({
    watch,
    prices: new Array<Tables<"flight_prices">>(),
  }));
  if (!results.length) return results;
  // Fetch one ordered stream per trip, independent of how many trackers it has.
  const byId = new Map(results.map((item) => [item.watch.id, item]));
  for (let offset = 0; ; offset += 200) {
    const page = await client
      .from("flight_prices")
      .select("*,flight_trackers!inner(trip_id)")
      .eq("flight_trackers.trip_id", id)
      .order("observed_at")
      .order("tracker_id")
      .range(offset, offset + 199);
    if (page.error) throw new Error("Price history unavailable");
    for (const price of page.data) {
      const item = byId.get(price.tracker_id);
      if (item && item.watch.baseline === price.baseline)
        item.prices.push(price);
    }
    if (page.data.length < 200) return results;
  }
}
