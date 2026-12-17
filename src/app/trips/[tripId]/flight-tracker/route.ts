import { session } from "@/server/session";
import { configuration } from "@/server/supabase/client";
import { tripAccess, validId } from "@/server/trips";
import { normalize, states } from "@/features/flights/model";
import { minorUnits } from "@/features/trips/model";
import { runFlight } from "@/server/serpapi/worker";

export const maxDuration = 45;
function fail(error: string, status = 400) {
  return Response.json({ error }, { status });
}

export async function POST(
  request: Request,
  context: RouteContext<"/trips/[tripId]/flight-tracker">,
) {
  if (request.headers.get("origin") !== configuration()?.origin)
    return fail("Invalid origin.", 403);
  const account = await session();
  if (!account) return fail("Please sign in again.", 401);
  const { tripId } = await context.params;
  const access = await tripAccess(tripId);
  if (!access) return fail("Trip unavailable.", 403);
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Invalid form.");
  const field = (name: string) => String(form.get(name) ?? "").trim();
  const action = field("action"),
    watch = action === "create" ? tripId : field("watch");
  if (!validId(watch)) return fail("Invalid tracker.");
  if (access.role === "viewer" && !["follow", "read", "mute"].includes(action))
    return fail("Only owners and editors can manage trackers.", 403);
  const { client } = account;
  const expected = Number(field("revision"));
  if (action === "refresh") {
    const { data } = await client
      .from("flight_trackers")
      .select("id,paused,revision")
      .eq("id", watch)
      .eq("trip_id", tripId)
      .maybeSingle();
    if (!data || data.paused || data.revision !== expected)
      return fail("Tracker unavailable. Reload to check its status.", 409);
    const state = await runFlight({ client, id: watch });
    return Response.json({ message: states[state] ?? "Check unavailable." });
  }
  const editing = action === "create" || action === "edit";
  const params = editing ? normalize(Object.fromEntries(form)) : null;
  if (
    editing &&
    (!params || params.outbound_date < new Date().toISOString().slice(0, 10))
  )
    return fail(
      "Check airport and airline codes, dates, passenger count and cabin. Departure must be today or later (UTC).",
    );
  const goal = params ? minorUnits(field("target"), params.currency) : null;
  if (editing && (!goal || !Number.isSafeInteger(goal)))
    return fail("Enter a positive target in the selected currency.");
  const { error } = await client.rpc("manage_flight", {
    trip: tripId,
    watch,
    expected,
    action,
    params: params ?? undefined,
    goal: goal ?? undefined,
    alerts: form.has("alerts"),
  });
  if (error) {
    if (error.code === "23505")
      return fail(
        "This trip already tracks that search. Edit its target instead.",
      );
    if (error.code === "40001")
      return fail("This tracker changed. Reload before saving.", 409);
    return fail(
      "Couldn’t update the tracker. Check your access and try again.",
      422,
    );
  }
  return Response.json({
    message: action === "create" ? "Tracker saved." : "Updated.",
  });
}
