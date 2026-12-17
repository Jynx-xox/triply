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
  return Promise.all(
    data.map(async (watch) => {
      const prices: Tables<"flight_prices">[] = [];
      for (;;) {
        const page = await client
          .from("flight_prices")
          .select("*")
          .eq("tracker_id", watch.id)
          .eq("baseline", watch.baseline)
          .order("observed_at")
          .range(prices.length, prices.length + 199);
        if (page.error) throw new Error("Price history unavailable");
        prices.push(...page.data);
        if (page.data.length < 200) break;
      }
      return { watch, prices };
    }),
  );
}
