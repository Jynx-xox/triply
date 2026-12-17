import { tripMutation, fail } from "@/server/tripMutation";
import { validId } from "@/server/trips";
import { runTravel } from "@/server/serpapi/worker";
import { states } from "@/features/flights/model";

export const maxDuration = 45;
export async function POST(
  request: Request,
  context: RouteContext<"/trips/[tripId]/stays">,
) {
  const { tripId: trip } = await context.params;
  const input = await tripMutation(request, trip);
  if (input instanceof Response) return input;
  const { client, role, field, action } = input;
  if (role === "viewer" && !["follow", "mute", "read"].includes(action))
    return fail("Only editors can change accommodation.", 403);
  const search = field("search"),
    choice = field("choice");
  if (
    action !== "search" &&
    (!validId(search) || (choice && !/^[a-f0-9]{64}$/.test(choice)))
  )
    return fail("Invalid selection.");
  const run = async (id: string) => {
    const state = await runTravel({ client, id });
    return Response.json({
      message:
        state === "idle"
          ? "Check your trip and stay dates."
          : state === "unavailable"
            ? "No comparable stay total was returned."
            : (states[state] ?? "Search unavailable."),
    });
  };
  if (action === "refresh") {
    const { data } = await client
      .from("stay_searches")
      .select("id")
      .eq("trip_id", trip)
      .eq("id", search)
      .maybeSingle();
    return data ? run(data.id) : fail("Search unavailable.", 404);
  }
  const code = field("currency");
  if (action === "search" && !Intl.supportedValuesOf("currency").includes(code))
    return fail("Select a currency.");
  const { data, error } = await client.rpc(
    "manage_stay",
    action === "search"
      ? {
          action,
          trip,
          destination: field("destination"),
          arrival: field("arrival"),
          departure: field("departure"),
          adults: Number(field("guests")),
          room_count: Number(field("rooms")),
          code,
        }
      : { action, trip, search, choice, expected: Number(field("revision")) },
  );
  if (error || !data)
    return fail(
      action === "search"
        ? "Use future dates for 1–60 nights and 1–6 adults per room."
        : "Selection changed or unavailable. Reload before trying again.",
      409,
    );
  return action === "search"
    ? run(data)
    : Response.json({ message: "Updated." });
}
