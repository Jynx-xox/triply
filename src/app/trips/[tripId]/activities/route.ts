import { configuration } from "@/server/supabase/client";
import { session } from "@/server/session";
import { tripAccess, validId } from "@/server/trips";
import { categories, webLink } from "@/features/itinerary/model";
import { minorUnits } from "@/features/trips/model";

function fail(error: string, status = 400) {
  return Response.json({ error }, { status });
}

export async function POST(
  request: Request,
  context: RouteContext<"/trips/[tripId]/activities">,
) {
  if (request.headers.get("origin") !== configuration()?.origin)
    return fail("Invalid origin.", 403);
  const { tripId } = await context.params;
  const account = await session();
  if (!account) return fail("Please sign in again.", 401);
  const access = await tripAccess(tripId);
  if (!access || access.role === "viewer")
    return fail("You can’t change this itinerary.", 403);
  const { trip } = access;
  if (Number(request.headers.get("content-length")) > 100000)
    return fail("Shorten your entry.", 413);
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Invalid activity data.");
  const field = (key: string) => String(form.get(key) ?? "").trim();
  const operation = field("operation");
  const item = operation === "create" ? tripId : field("id");
  if (
    !validId(item) ||
    !["create", "edit", "move", "duplicate", "delete"].includes(operation)
  )
    return fail("Invalid operation.");
  const conflict = () =>
    fail(
      "This itinerary changed. Reload the page to review the latest version before trying again.",
      409,
    );
  if (Number(field("revision")) !== trip.revision) return conflict();
  const day = field("day") || null;
  if (
    day &&
    (!/^\d{4}-\d\d-\d\d$/.test(day) ||
      day < trip.start_date ||
      day > trip.end_date)
  )
    return fail("Choose a date within the trip.");
  const payload: Record<string, string | number | null> = { day };
  if (operation === "move") {
    const position = Number(field("position"));
    if (!Number.isSafeInteger(position) || position < 1)
      return fail("Select a valid position.");
    payload.position = position;
  }
  if (operation === "create" || operation === "edit") {
    const title = field("title"),
      category = field("category");
    if (!title || title.length > 150 || !categories.some((c) => c === category))
      return fail("Enter a title and select a category.");
    const start_time = field("start_time") || null,
      end_time = field("end_time") || null;
    const duration_minutes = field("duration_minutes")
      ? Number(field("duration_minutes"))
      : null;
    if (
      [start_time, end_time].some(
        (t) => t && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t),
      )
    )
      return fail("Use a valid local time.");
    if (
      end_time &&
      (!start_time || start_time === end_time || duration_minutes !== null)
    )
      return fail(
        "An end time requires a different start time. Choose an end time or duration.",
      );
    if (
      duration_minutes !== null &&
      (!Number.isInteger(duration_minutes) ||
        duration_minutes < 1 ||
        duration_minutes > 10080)
    )
      return fail("Duration must be 1 to 10,080 minutes.");
    const website = field("website") ? webLink(field("website")) : null;
    if (field("website") && !website)
      return fail("Use a valid HTTP or HTTPS link without credentials.");
    const latitude = field("latitude") ? Number(field("latitude")) : null;
    const longitude = field("longitude") ? Number(field("longitude")) : null;
    if (
      (latitude === null) !== (longitude === null) ||
      (latitude !== null && !(Math.abs(latitude) <= 90)) ||
      (longitude !== null && !(Math.abs(longitude) <= 180))
    )
      return fail("Enter both coordinates within their valid ranges.");
    let currency = trip.currency;
    if (operation === "edit") {
      const { data } = await account.client
        .from("activities")
        .select("cost_minor,currency")
        .eq("trip_id", tripId)
        .eq("id", item)
        .maybeSingle();
      if (!data) return fail("Activity unavailable.", 404);
      if (data.cost_minor !== null) currency = data.currency;
    }
    const cost_minor = minorUnits(field("cost"), currency);
    if (Number.isNaN(cost_minor))
      return fail("Enter a valid non-negative amount for " + currency + ".");
    Object.assign(payload, {
      title,
      category,
      start_time,
      end_time,
      duration_minutes,
      website,
      latitude,
      longitude,
      cost_minor,
      address: field("address") || null,
      description: field("description") || null,
      notes: field("notes") || null,
    });
  }
  const { data, error } = await account.client.rpc("change_activity", {
    target: tripId,
    item,
    expected_revision: trip.revision,
    operation,
    payload,
  });
  if (error) {
    if (error.code === "40001") return conflict();
    if (error.code === "42501")
      return fail("You can’t change that activity.", 403);
    if (error.code === "22008")
      return fail(
        "This date or local time doesn’t exist. Check the trip dates and daylight saving change.",
      );
    return fail("Unable to save. Check the fields and try again.", 422);
  }
  return Response.json({ id: data });
}
