import { fail, tripMutation } from "@/server/tripMutation";
import { validId } from "@/server/trips";
import { webLink } from "@/features/itinerary/model";
import { minorUnits } from "@/features/trips/model";
import { localInput, kinds } from "@/features/reservations/model";
import { upload, removeFile } from "@/server/documents";

export async function POST(
  request: Request,
  context: RouteContext<"/trips/[tripId]/bookings">,
) {
  const { tripId } = await context.params;
  const input = await tripMutation(request, tripId, 2050000);
  if (input instanceof Response) return input;
  const { field, action, client, user, role, form } = input;
  if (role === "viewer") return fail("Viewers cannot change bookings.", 403);
  const id = field("id"),
    revision = Number(field("revision"));
  const conflict = () =>
    fail("Booking changed. Reload to see the latest version.", 409);
  if (action !== "create") {
    if (!validId(id)) return fail("Invalid booking.");
    const { data } = await client
      .from("reservations")
      .select("creator,revision")
      .eq("trip_id", tripId)
      .eq("id", id)
      .maybeSingle();
    if (!data || (role !== "owner" && data.creator !== user.id))
      return fail("Booking unavailable.", 403);
    if (data.revision !== revision) return conflict();
    if (action === "schedule") {
      const { error } = await client.rpc("schedule_booking", {
        trip: tripId,
        booking: id,
        expected: revision,
        trip_revision: Number(field("tripRevision")),
      });
      if (error?.code === "22008")
        return fail("Check that the reservation starts during this trip.");
      return error
        ? conflict()
        : Response.json({ message: "Added to itinerary." });
    }
    if (action === "attach") return upload(client, id, form.get("file"));
    if (action === "remove") return removeFile(client, id, field("fileId"));
    if (action === "delete") {
      const result = await client
        .from("reservations")
        .delete()
        .eq("trip_id", tripId)
        .eq("id", id)
        .eq("revision", revision)
        .select("id")
        .single();
      if (result.error?.code === "23503")
        return fail(
          "Remove the attachments before deleting this booking.",
          409,
        );
      return result.error
        ? conflict()
        : Response.json({ message: "Booking deleted." });
    }
    if (action !== "edit") return fail("Invalid action.");
  }
  const starts_local = field("start"),
    ends_local = field("end") || null,
    activity_id = field("activity") || null;
  const name = field("name"),
    kind = field("kind"),
    currency = field("currency"),
    website = field("website");
  if (
    !name ||
    !kinds.includes(kind) ||
    !Intl.supportedValuesOf("currency").includes(currency)
  )
    return fail("Check the name, booking type and currency.");
  if (
    !localInput(starts_local) ||
    (ends_local && (!localInput(ends_local) || ends_local < starts_local))
  )
    return fail("Enter valid start and end times in order.");
  if (website && (!webLink(website) || !website.startsWith("https://")))
    return fail("Enter an HTTPS booking URL without login credentials.");
  const cost_minor = minorUnits(field("cost"), currency);
  if (Number.isNaN(cost_minor))
    return fail("Check the amount and decimal places for this currency.");
  if (
    activity_id &&
    (!validId(activity_id) ||
      !(
        await client
          .from("activities")
          .select("id")
          .eq("id", activity_id)
          .eq("trip_id", tripId)
          .maybeSingle()
      ).data)
  )
    return fail("Choose an activity in this trip.");
  const values = {
    kind,
    name,
    starts_local,
    ends_local,
    activity_id,
    website: website || null,
    confirmation: field("confirmation") || null,
    address: field("address") || null,
    notes: field("notes") || null,
    currency,
    cost_minor,
    shared: form.has("shared"),
  };
  const query =
    action === "create"
      ? client.from("reservations").insert({ ...values, trip_id: tripId })
      : client
          .from("reservations")
          .update(values)
          .eq("id", id)
          .eq("trip_id", tripId)
          .eq("revision", revision);
  const result = await query.select("id").maybeSingle();
  if (result.error)
    return fail(
      "Check field lengths and that these times exist in the trip’s time zone.",
    );
  return result.data
    ? Response.json({ message: "Reservation saved." })
    : conflict();
}
