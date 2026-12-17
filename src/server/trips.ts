import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { requireAccount } from "@/server/session";

export const columns =
  "id,title,destination,stops,start_date,end_date,time_zone,theme,currency,budget_minor,estimates,archived_at,has_cover,revision";
export function validId(id: string) {
  return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
}

export const tripAccess = cache(async (id: string) => {
  const { client, user } = await requireAccount();
  if (!validId(id)) return null;
  const { data, error } = await client
    .from("trips")
    .select(`${columns},trip_members!inner(role)`)
    .eq("id", id)
    .eq("trip_members.user_id", user.id)
    .maybeSingle();
  if (error) throw new Error("Trip unavailable");
  if (!data) return null;
  const { trip_members, ...trip } = data;
  const role = trip_members[0]?.role;
  return role ? { trip, role } : null;
});

export const requireTrip = cache(async (id: string) => {
  const access = await tripAccess(id);
  if (!access) notFound();
  return access;
});

export async function roster(id: string) {
  await requireTrip(id);
  const { client } = await requireAccount();
  const { data, error } = await client.rpc("trip_roster", { target: id });
  if (error) throw new Error("Members unavailable");
  if (!data.length) notFound();
  return data;
}
