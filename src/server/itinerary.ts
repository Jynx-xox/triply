import "server-only";
import { requireTrip } from "./trips";
import { requireAccount } from "./session";
import type { Activity } from "@/features/itinerary/model";

export async function itinerary(id: string) {
  const { trip, role } = await requireTrip(id);
  const { client } = await requireAccount();
  const activities: Activity[] = [];
  for (;;) {
    const { data, error } = await client
      .from("activities")
      .select("*,reservations(id,name)")
      .eq("trip_id", id)
      .order("day")
      .order("position")
      .range(activities.length, activities.length + 199);
    if (error) throw new Error("Could not load activities");
    activities.push(...data);
    if (data.length < 200) break;
  }
  return { trip, role, activities };
}

export async function upcoming(id: string) {
  await requireTrip(id);
  const { client } = await requireAccount();
  const { data, error } = await client
    .from("activities")
    .select("title,day,start_time")
    .eq("trip_id", id)
    .gte("starts_at", new Date().toISOString())
    .order("starts_at")
    .limit(3);
  if (error) throw new Error("Could not load the schedule");
  return data;
}
