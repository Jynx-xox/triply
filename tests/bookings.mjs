import { exerciseOffline } from "./mobile.mjs";
import { invite, changeMember } from "./collaboration.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Buffer } from "node:buffer";
import process from "node:process";
import { parseHotels, stayCriteria } from "../src/server/serpapi/hotels.ts";
import { minorUnits } from "../src/features/trips/model.ts";
import { localSQL } from "./flights.mjs";

test("hotel quotes use only comparable, tax-inclusive stay totals and stable property identities", () => {
  const c = stayCriteria({
    q: "tokyo",
    check_in_date: "2099-04-05",
    check_out_date: "2099-04-10",
    currency: "JPY",
    engine: "google_hotels",
    adults: "2",
  });
  const offer = {
    name: "Hotel A",
    property_token: "test-property",
    rate_per_night: { extracted_lowest: 10 },
    total_rate: { extracted_after_taxes_fees: 15000 },
  };
  const response = {
    search_metadata: { status: "Success" },
    search_parameters: { ...c, adults: 2 },
    properties: [
      offer,
      { ...offer, total_rate: { extracted_after_taxes_fees: 14000 } },
    ],
  };
  const quote = parseHotels(response, c, minorUnits);
  assert.equal(quote.amount, 14000);
  assert.equal(quote.details.length, 1);
  assert.ok(!JSON.stringify(quote).includes("test-property"));
  for (const override of [
    { error: "failed" },
    {
      properties: [
        { ...offer, total_rate: { extracted_before_taxes_fees: 1 } },
      ],
    },
    { search_parameters: { ...c, currency: "USD" } },
    { search_parameters: { ...c, adults: 1 } },
  ])
    assert.equal(
      parseHotels({ ...response, ...override }, c, minorUnits),
      null,
    );
});

function ok(result) {
  assert.ifError(result.error);
  return result.data;
}
export async function exerciseBookings(
  page,
  owner,
  origin,
  path,
  other,
  png,
  fits,
) {
  const url = origin + path,
    trip_id = path.split("/").pop();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (name) => page.locator('[name="' + name + '"]');
  const save = async (name, route) => {
    const done = page.waitForResponse(
      (r) => r.url() === url + "/" + route && r.request().method() === "POST",
    );
    await button(name).click();
    const res = await done;
    assert.equal(res.status(), 200, await res.text());
  };
  await page.goto(url + "/accommodation");
  await page.getByText(/Live searches are disabled/).waitFor();
  await field("guests").fill("3");
  await field("rooms").fill("2");
  await save("Save search", "stays");
  await page.getByText(/Stay total for one room/).waitFor();
  await fits();
  const search = ok(
    await owner.from("stay_searches").select().eq("trip_id", trip_id).single(),
  );
  assert.equal(search.criteria.adults, "2");
  assert.match(search.id, /^[0-9a-f-]{36}$/);
  const key = "b".repeat(64);
  localSQL(
    `update public.stay_searches set checked_at=clock_timestamp(),offers='[{"key":"${key}","name":"Test inn","amount":18000,"rating":4}]' where id='${search.id}'`,
  );
  await page.reload();
  await save("Save option", "stays");
  await page.getByRole("heading", { name: "Compare saved options" }).waitFor();
  if (process.env.TEST_SCREENSHOT)
    await page.screenshot({ path: ".next/stays-mobile.png", fullPage: true });
  await fits();
  const saved = page.locator("article").filter({ hasText: "Saved option" });
  await saved.getByText("Monitor & notify").click();
  await saved.getByText("Pause monitoring").click();
  await saved.getByText("Monitor & notify").waitFor();
  assert.deepEqual(
    ok(await other.from("stay_searches").select().eq("trip_id", trip_id)),
    [],
  );
  assert.ok(
    (
      await other.rpc("manage_stay", {
        trip: trip_id,
        action: "delete",
        search: search.id,
        expected: 1,
      })
    ).error,
  );
  const trip = ok(
    await owner.from("trips").select("revision").eq("id", trip_id).single(),
  );
  const activity = ok(
    await owner.rpc("change_activity", {
      target: trip_id,
      item: trip_id,
      operation: "create",
      expected_revision: trip.revision,
      payload: {
        day: "2099-04-05",
        start_time: "15:00",
        title: "Check in",
        category: "Accommodation",
        address: "Station road",
      },
    }),
  );
  await page.goto(url + "/reservations");
  await button("Add reservation").click();
  await field("kind").selectOption("Hotel");
  await field("activity").selectOption(activity);
  await button("Fill empty fields from activity").click();
  assert.equal(await field("name").inputValue(), "Check in");
  await field("name").fill("Booked stay");
  await field("confirmation").fill("Local booking");
  await field("cost").fill("18000");
  await save("Save reservation", "bookings");
  await page.getByText("Local booking").waitFor();
  await fits();
  const b = ok(
    await owner.from("reservations").select().eq("trip_id", trip_id).single(),
  );
  assert.equal(b.activity_id, activity);
  assert.equal(b.cost_minor, 18000);
  const membership = {
    trip_id,
    user_id: (await other.auth.getUser()).data.user.id,
  };
  await invite(owner, other, membership.trip_id);
  const visible = async () =>
    ok(await other.from("reservations").select().eq("trip_id", trip_id));
  assert.deepEqual(await visible(), []);
  const upload = async (buffer, mimeType, name) =>
    await page.request.post(url + "/bookings", {
      headers: { Origin: origin },
      multipart: {
        id: b.id,
        action: "attach",
        revision: String(b.revision),
        file: { name, mimeType, buffer },
      },
    });
  assert.equal(
    (await upload(png, "application/pdf", "fake.pdf")).status(),
    400,
  );
  assert.equal(
    (await upload(Buffer.alloc(2000001), "image/png", "large.png")).status(),
    400,
  );
  await page.getByText(/Documents \(0\)/).click();
  await field("file").setInputFiles({
    name: "ticket.png",
    mimeType: "image/png",
    buffer: png,
  });
  await save("Attach file", "bookings");
  await page.getByText(/ticket.png/).waitFor();
  if (process.env.TEST_SCREENSHOT)
    await page.screenshot({ path: ".next/booking-mobile.png", fullPage: true });
  const file = ok(
    await owner
      .from("reservation_files")
      .select()
      .eq("reservation_id", b.id)
      .single(),
  );
  const doc = url + "/documents/" + file.id;
  const response = await page.request.get(doc);
  assert.equal(response.status(), 200);
  assert.match(response.headers()["content-disposition"], /attachment/);
  assert.equal((await globalThis.fetch(doc)).status, 404);
  const events = async () =>
    ok(
      await other.from("trip_history").select("summary").eq("trip_id", trip_id),
    );
  assert.ok(
    !(await events()).some((e) => /reservation|document/.test(e.summary)),
  );
  const bucket = other.storage.from("triply-documents");
  assert.ok((await bucket.download(file.id)).error);
  assert.ok((await owner.from("reservations").delete().eq("id", b.id)).error);
  assert.ok((await owner.from("trips").delete().eq("id", trip_id)).error);
  const pdf = await page.pdf();
  const pdfResult = await upload(pdf, "application/pdf", "confirmation.pdf");
  assert.equal(pdfResult.status(), 200, await pdfResult.text());
  assert.equal((await upload(png, "image/png", "another.png")).status(), 200);
  assert.equal((await upload(png, "image/png", "limit.png")).status(), 409);
  const extras = ok(
    await owner
      .from("reservation_files")
      .select()
      .eq("reservation_id", b.id)
      .neq("id", file.id),
  );
  for (const extra of extras) {
    const get = await page.request.get(url + "/documents/" + extra.id);
    assert.equal(get.status(), 200);
    if (extra.mime === "application/pdf")
      assert.deepEqual(await get.body(), pdf);
    const remove = await page.request.post(url + "/bookings", {
      headers: { Origin: origin },
      form: {
        action: "remove",
        id: b.id,
        fileId: extra.id,
        revision: String(b.revision),
      },
    });
    assert.equal(remove.status(), 200);
  }
  await button("Edit reservation").click();
  await field("shared").check();
  await save("Save reservation", "bookings");
  await page.getByText("All trip members").waitFor();
  assert.equal((await visible()).length, 1);
  assert.ok(
    (await events()).some((e) => e.summary === "updated a reservation"),
  );
  assert.ok(ok(await bucket.download(file.id)).size);
  assert.deepEqual(
    ok(await other.from("reservations").delete().eq("id", b.id).select()),
    [],
  );
  await changeMember(owner, membership.trip_id, membership.user_id);
  assert.ok((await bucket.download(file.id)).error);
  await exerciseOffline(page, origin, path, owner);
  await page.goto(url);
  await page.getByRole("link", { name: "Booked stay" }).click();
  await page.getByText("Itinerary · Check in").click();
  await page.getByText("Reservation · Booked stay").click();
  await page.getByText(/Documents \(1\)/).click();
  page.once("dialog", (d) => d.accept());
  await save("Remove file", "bookings");
  await page.getByText(/Documents \(0\)/).waitFor();
  assert.equal((await page.request.get(doc)).status(), 404);
  page.once("dialog", (d) => d.accept());
  await save("Delete reservation", "bookings");
  await page.getByText("No reservations to show").waitFor();
  assert.ok(
    ok(await owner.from("activities").select().eq("id", activity).single()),
  );
  await button("Add reservation").click();
  await field("kind").selectOption("Train");
  await field("name").fill("Morning train");
  await field("start").fill("2099-04-06T09:00");
  await field("end").fill("2099-04-06T11:00");
  await field("shared").check();
  await field("notes").fill("Private reference");
  await save("Save reservation", "bookings");
  await save("Add to itinerary", "bookings");
  await page.getByText("Itinerary · Morning train").waitFor();
  const rail = ok(
    await owner
      .from("activities")
      .select()
      .eq("trip_id", trip_id)
      .eq("title", "Morning train")
      .single(),
  );
  assert.equal(rail.notes, null);
  assert.equal(rail.end_time, "11:00:00");
  assert.equal(rail.category, "Transportation");
}
