import "server-only";
import { requireTrip } from "./trips";
import { requireAccount } from "./session";
export async function upcomingBookings(id: string) {
  const { trip } = await requireTrip(id);
  const { client } = await requireAccount();
  const now = new Intl.DateTimeFormat("sv-SE", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: trip.time_zone,
  }).format(new Date());
  const { data, error } = await client
    .from("reservations")
    .select("id,name,kind,starts_local")
    .eq("trip_id", id)
    .gte("starts_local", now)
    .order("starts_local")
    .limit(3);
  if (error) throw new Error("Could not load upcoming bookings.");
  return data;
}
export async function reservations(id: string) {
  const { trip, role } = await requireTrip(id);
  const { client, user } = await requireAccount();
  const [bookings, activities] = await Promise.all([
    client
      .from("reservations")
      .select("*,reservation_files(id,filename,bytes)")
      .eq("trip_id", id)
      .order("starts_local"),
    client
      .from("activities")
      .select("id,title,day,start_time,address,cost_minor,currency,website")
      .eq("trip_id", id)
      .order("day")
      .order("position"),
  ]);
  if (bookings.error || activities.error)
    throw new Error("Could not load reservations.");
  return {
    trip,
    role,
    bookings: bookings.data,
    activities: activities.data,
    actor: user.id,
  };
}
