import { tripMutation, fail } from "@/server/tripMutation";
import { validId } from "@/server/trips";
import { timeText } from "@/features/itinerary/model";
import { wallTime } from "@/features/reservations/model";
import { locations } from "@/features/trips/model";
import type { Snapshot, Plan } from "@/features/offline/storage";

const denied = () => fail("Trip unavailable.", 403);
const unavailable = () =>
  fail("Could not load the full plan. Try again later.", 503);
const limit = 500;
export async function POST(
  request: Request,
  context: RouteContext<"/trips/[tripId]/snapshot">,
) {
  const { tripId: id } = await context.params;
  const input = await tripMutation(request, id, 48000);
  if (input instanceof Response) return input;
  const { trip, user, client, action, field } = input;
  const [membership, signal] = await Promise.all([
    client
      .from("trip_members")
      .select("version")
      .eq("user_id", user.id)
      .eq("trip_id", id)
      .maybeSingle(),
    client
      .from("trip_sync")
      .select("stamp")
      .eq("trip_id", id)
      .eq("revoked", false)
      .maybeSingle(),
  ]);
  if (membership.error || signal.error) return unavailable();
  if (!membership.data || !signal.data) return denied();
  const version = membership.data.version,
    stamp = signal.data.stamp;
  if (action === "verify") {
    if (version !== field("version")) return denied();
    if (stamp !== field("stamp")) {
      let ids: unknown;
      try {
        ids = JSON.parse(field("bookings"));
      } catch {
        return denied();
      }
      if (
        !Array.isArray(ids) ||
        ids.length > limit ||
        !ids.every((v) => typeof v === "string" && validId(v))
      )
        return denied();
      // Sharing can be withdrawn while the traveler is still a member.
      for (let i = 0; i < ids.length; i += 50) {
        const batch = ids.slice(i, i + 50);
        const result = await client
          .from("reservations")
          .select("id")
          .eq("trip_id", id)
          .in("id", batch);
        if (result.error) return unavailable();
        if (result.data.length !== batch.length) return denied();
      }
    }
    return new Response(null, { status: 204 });
  }
  const selection = {
    itinerary: field("itinerary") === "1",
    reservations: field("reservations") === "1",
    addresses: field("addresses") === "1",
  };
  if (action !== "read" || !(selection.itinerary || selection.reservations))
    return fail("Select at least one section.");
  const plan: Plan = {
    title: trip.title,
    destinations: locations(trip),
    start: trip.start_date,
    end: trip.end_date,
    zone: trip.time_zone,
  };
  const bookingIds: string[] = [];
  const tooMany = () =>
    fail("This trip exceeds the 500 item limit per section.", 422);
  if (selection.itinerary) {
    const { data, error } = await client
      .from("activities")
      .select(
        "title,category,day,start_time,end_time,ends_at,duration_minutes,address",
      )
      .eq("trip_id", id)
      .order("day", { nullsFirst: false })
      .order("position")
      .limit(limit + 1);
    if (error) return unavailable();
    if (data.length > limit) return tooMany();
    plan.activities = data.map((a) => ({
      title: a.title,
      kind: a.category,
      day: a.day,
      time: timeText(a, trip.time_zone),
      address: selection.addresses ? (a.address ?? undefined) : undefined,
    }));
  }
  if (selection.reservations) {
    const { data, error } = await client
      .from("reservations")
      .select("id,name,kind,starts_local,ends_local,address")
      .eq("trip_id", id)
      .order("starts_local")
      .order("id")
      .limit(limit + 1);
    if (error) return unavailable();
    if (data.length > limit) return tooMany();
    plan.bookings = data.map((b) => {
      bookingIds.push(b.id);
      return {
        title: b.name,
        kind: b.kind,
        day: b.starts_local.slice(0, 10),
        time:
          b.starts_local.slice(11, 16) +
          (b.ends_local ? " – " + wallTime(b.ends_local) : ""),
        address: selection.addresses ? (b.address ?? undefined) : undefined,
      };
    });
  }
  const snapshot: Snapshot = {
    id,
    version,
    stamp,
    selection,
    bookingIds,
    plan,
    synced: new Date().toISOString(),
  };
  return Response.json(snapshot, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
