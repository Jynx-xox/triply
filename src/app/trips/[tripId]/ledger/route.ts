import { fail, tripMutation } from "@/server/tripMutation";
import { validate } from "@/server/documents";
import { validId } from "@/server/trips";
import { categories, converted } from "@/features/expenses/math";
import { minorUnits } from "@/features/trips/model";

export async function POST(
  request: Request,
  context: RouteContext<"/trips/[tripId]/ledger">,
) {
  const { tripId: trip_id } = await context.params;
  const input = await tripMutation(request, trip_id, 2050000);
  if (input instanceof Response) return input;
  const { role, action, field, client, trip, form } = input;
  if (role === "viewer")
    return fail("Only owners and editors can change expenses.", 403);
  const ok = () => Response.json({ message: "Saved." });
  const conflict = () =>
    fail("The record changed or is unavailable. Reload before retrying.", 409);
  const base = trip.currency,
    revision = Number(field("revision")),
    id = field("id");
  if (action === "traveler") {
    const name = field("name");
    if (!name || name.length > 60) return fail("Enter a traveler name.");
    return (await client.from("travelers").insert({ trip_id, name })).error
      ? fail("Could not add traveler.")
      : ok();
  }
  if (field("base") !== base) return conflict();
  if (action === "budget") {
    if (role !== "owner")
      return fail("Only the owner can change the trip budget.", 403);
    const estimates: Record<string, number> = {};
    for (const c of categories) {
      const value = minorUnits(field(c), base);
      if (Number.isNaN(value)) return fail("Check the " + c + " estimate.");
      if (value !== null) estimates[c] = value;
    }
    const budget_minor = minorUnits(field("budget"), base);
    if (Number.isNaN(budget_minor)) return fail("Check the total budget.");
    const result = await client
      .from("trips")
      .update({ budget_minor, estimates })
      .eq("id", trip_id)
      .eq("revision", revision)
      .select("id")
      .single();
    return result.error ? conflict() : ok();
  }
  if (action !== "create") {
    if (!validId(id)) return fail("Invalid entry.");
    const match = { trip_id, id, revision };
    if (action === "delete") {
      const result = await client
        .from("expenses")
        .delete()
        .match(match)
        .select("id")
        .single();
      if (result.error?.code === "23503")
        return fail("Remove the receipt before deleting.");
      return result.error ? conflict() : ok();
    }
    if (action === "attach" || action === "remove") {
      const { data } = await client
        .from("expenses")
        .select("id")
        .match(match)
        .neq("method", "Settlement")
        .single();
      if (!data) return conflict();
      const storage = client.storage.from("triply-documents");
      if (action === "remove") {
        const key = field("receipt");
        if (
          !validId(key) ||
          !(
            await client
              .from("receipts")
              .select("id")
              .match({ expense_id: id, id: key })
              .single()
          ).data
        )
          return conflict();
        if ((await storage.remove(["receipts/" + key])).error)
          return fail("Storage unavailable.");
        return (
          await client
            .from("receipts")
            .delete()
            .eq("id", key)
            .select("id")
            .single()
        ).error
          ? conflict()
          : ok();
      }
      const file = form.get("file");
      if (!(file instanceof File)) return fail("Choose a receipt.");
      const bytes = await validate(file);
      if (!bytes) return fail("Upload a PDF, JPEG, PNG or WebP up to 2 MB.");
      const { data: slot } = await client
        .from("receipts")
        .insert({ expense_id: id, bytes: bytes.length, mime: file.type })
        .select("id")
        .single();
      if (!slot)
        return fail("Limit reached. One receipt per expense and 50 overall.");
      const result = await storage.upload("receipts/" + slot.id, bytes, {
        contentType: file.type,
        cacheControl: "0",
      });
      if (result.error) {
        await client.from("receipts").delete().eq("id", slot.id);
        return fail("Upload failed.");
      }
      return ok();
    }
    if (action !== "edit") return fail("Invalid action.");
  }
  const method = field("method"),
    settle = method === "Settlement",
    currency = settle ? base : field("currency");
  if (!Intl.supportedValuesOf("currency").includes(currency))
    return fail("Choose a currency.");
  const amount_minor = minorUnits(field("amount"), currency),
    rate = currency === base ? "1" : field("rate");
  if (!amount_minor)
    return fail("Enter a positive amount with valid currency precision.");
  try {
    if (converted(amount_minor, currency, base, rate) === 0n)
      return fail("Converted amount rounds to zero.");
  } catch {
    return fail("Use a positive rate with up to 12 decimal places.");
  }
  const payer = field("payer"),
    spent_on = field("date"),
    description = settle ? "Settlement" : field("description"),
    category = settle ? "Settlement" : field("category");
  if (!validId(payer) || !description || !/^\d{4}-\d\d-\d\d$/.test(spent_on))
    return fail("Check payer, date and description.");
  const weights: Record<string, number> = {};
  if (settle) {
    const recipient = field("recipient");
    if (!validId(recipient) || recipient === payer)
      return fail("Select two different travelers.");
    weights[recipient] = 1;
  } else {
    if (
      !categories.includes(category) ||
      !["Equal", "Amounts", "Percent"].includes(method)
    )
      return fail("Check category and split.");
    for (const [key, value] of form) {
      if (!validId(key) || !value) continue;
      const part =
        method === "Equal"
          ? 1
          : minorUnits(String(value), method === "Percent" ? "USD" : currency);
      if (part === null || Number.isNaN(part))
        return fail(
          "Check split amounts. Percentages allow two decimal places.",
        );
      if (part) weights[key] = part;
    }
    const sum = Object.values(weights).reduce((x, y) => x + y, 0);
    if (!sum) return fail("Include at least one traveler.");
    if (method === "Amounts" && sum !== amount_minor)
      return fail("Shares must equal the original amount.");
    if (method === "Percent" && sum !== 10000)
      return fail("Percentages must total 100%.");
  }
  const values = {
    method,
    amount_minor,
    rate,
    payer,
    spent_on,
    description,
    category,
    currency,
    weights,
  };
  const query =
    action === "create"
      ? client
          .from("expenses")
          .insert({ ...values, trip_id, base_currency: base })
      : client.from("expenses").update(values).match({ id, trip_id, revision });
  const result = await query.select("id").single();
  return result.error ? conflict() : ok();
}
