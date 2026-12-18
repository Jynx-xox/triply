import sharp from "sharp";
import { configuration } from "@/server/supabase/client";
import { session } from "@/server/session";
import { tripAccess } from "@/server/trips";
import { themes, minorUnits, digits } from "@/features/trips/model";

function fail(error: string, status = 400) {
  return Response.json({ error }, { status });
}
function validDate(value: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(value) &&
    value >= "0001-01-01" &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
  );
}

async function thumbnail(file: File) {
  if (file.size > 3_000_000) return null;
  try {
    const image = sharp(await file.arrayBuffer(), {
      limitInputPixels: 25_000_000,
    });
    const meta = await image.metadata();
    if (!["jpeg", "webp", "png"].includes(meta.format)) return null;
    const result = await image
      .rotate()
      .resize(960, 384)
      .jpeg({ quality: 75 })
      .toBuffer();
    if (result.length <= 66000) return result.toString("base64");
    const smaller = await image
      .resize(600, 240)
      .jpeg({ quality: 60 })
      .toBuffer();
    return smaller.length <= 66000 ? smaller.toString("base64") : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== configuration()?.origin)
    return fail("Invalid request origin.", 403);
  const account = await session();
  if (!account) return fail("Sign in again to continue.", 401);
  const length = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(length) || length < 1 || length > 3_100_000)
    return fail("Choose an image under 3 MB.", 413);
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Invalid form.");
  const { client } = account;
  const field = (name: string) => String(form.get(name) ?? "").trim();
  const action = field("action");
  const id = field("id");
  const revision = Number(field("revision"));
  const conflict = () =>
    fail(
      "This trip changed or is no longer available. Reload before trying again.",
      409,
    );
  const denied = () => fail("You don’t have permission to do that.", 403);
  const done = (destination: string) => Response.json({ destination });
  if (action !== "create") {
    const access = await tripAccess(id);
    if (!access || (action !== "duplicate" && access.role !== "owner"))
      return denied();
    if (revision !== access.trip.revision) return conflict();
    if (action === "duplicate") {
      const { data, error } = await client.rpc("copy_trip", {
        source_id: id,
        expected_revision: revision,
      });
      return error || !data ? conflict() : done("/trips/" + data);
    }
    if (action !== "edit") {
      if (!["delete", "archive", "restore"].includes(action))
        return fail("Invalid operation.");
      const query =
        action === "delete"
          ? client.from("trips").delete()
          : client.from("trips").update({
              archived_at:
                action === "archive" ? new Date().toISOString() : null,
            });
      const { data, error } = await query
        .eq("id", id)
        .eq("revision", revision)
        .select("id")
        .maybeSingle();
      if (action === "delete" && error?.code === "23503")
        return fail(
          "Remove booking documents and expense receipts before deleting this trip.",
          409,
        );
      if (error || !data) return conflict();
      return done(
        action === "restore"
          ? "/trips/" + id
          : action === "archive"
            ? "/trips?view=Archived"
            : "/trips",
      );
    }
  }
  const title = field("title");
  const places = form.getAll("place").map((value) => String(value).trim());
  const [destination, ...stops] = places;
  const start_date = field("start_date"),
    end_date = field("end_date"),
    time_zone = field("time_zone");
  const currency = field("currency"),
    theme = field("theme");
  if (!title || title.length > 120)
    return fail("Enter a trip name up to 120 characters.");
  if (
    !destination ||
    places.length > 20 ||
    places.some((p) => !p || p.length > 200)
  )
    return fail("Enter between 1 and 20 destinations.");
  if (!validDate(start_date) || !validDate(end_date) || start_date > end_date)
    return fail("Enter a valid date range.");
  if (
    time_zone !== "UTC" &&
    !Intl.supportedValuesOf("timeZone").includes(time_zone)
  )
    return fail("Select a time zone.");
  if (!Intl.supportedValuesOf("currency").includes(currency))
    return fail("Select a currency.");
  if (!themes.some((t) => t.name === theme)) return fail("Select a theme.");
  const budget_minor = minorUnits(field("budget"), currency);
  if (Number.isNaN(budget_minor))
    return fail(
      `Enter a non-negative budget with at most ${digits(currency)} decimal places and 15 total digits.`,
    );
  const file = form.get("image");
  let cover: string | null | undefined = form.has("remove") ? null : undefined;
  if (file instanceof File && file.size) {
    cover = await thumbnail(file);
    if (!cover)
      return fail(
        "Use a smaller JPEG, PNG or WebP image up to 3 MB and 25 megapixels.",
      );
  }
  const values = {
    title,
    destination,
    stops,
    start_date,
    end_date,
    time_zone,
    currency,
    budget_minor,
    theme,
    cover,
  };
  const query =
    action === "create"
      ? client.from("trips").insert(values)
      : client
          .from("trips")
          .update(values)
          .eq("id", id)
          .eq("revision", revision);
  const { data, error } = await query.select("id").maybeSingle();
  if (error?.code === "23514" && action === "edit")
    return fail(
      "Keep the current trip currency while expenses or category estimates exist.",
    );
  if (error)
    return fail(
      "Couldn’t save this trip. Check your details and permissions.",
      422,
    );
  return data ? done("/trips/" + data.id) : conflict();
}
