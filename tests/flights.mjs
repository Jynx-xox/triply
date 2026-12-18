import { invite, changeMember } from "./collaboration.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import "./quota-race.mjs";
import { URL } from "node:url";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { normalize, parameters } from "../src/features/flights/model.ts";
import { allowance, parseFare } from "../src/server/serpapi/parse.ts";
import { minorUnits } from "../src/features/trips/model.ts";

export function localSQL(input) {
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "supabase_db_triply",
      "psql",
      "-U",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { input, stdio: ["pipe", "ignore", "pipe"] },
  );
}

test("scheduled worker, cache, alert and shared quota transactions", () => {
  localSQL(readFileSync(new URL("./flight-worker.sql", import.meta.url)));
});
test("local database grants, RLS, storage and Realtime publication", () => {
  localSQL(readFileSync(new URL("./security.sql", import.meta.url)));
});

const criteria = {
  departure_id: "sfo",
  arrival_id: "lax",
  outbound_date: "2099-04-05",
  adults: "2",
  travel_class: "1",
  currency: "usd",
  include_airlines: "ua,aa, UA",
  stops: "1",
};

test("equivalent searches normalize to one key independent of targets", () => {
  const c = normalize(criteria);
  assert.deepEqual(
    c,
    normalize({
      ...criteria,
      departure_id: " SFO ",
      include_airlines: "AA, UA",
      target: "22",
    }),
  );
  assert.notDeepEqual(c, normalize({ ...criteria, adults: "1" }));
  assert.equal(parameters(c).type, "2");
  assert.equal(
    parameters(normalize({ ...criteria, return_date: "2099-04-07" })).type,
    "1",
  );
  assert.equal(normalize({ ...criteria, return_date: "2099-02-31" }), null);
  assert.equal(normalize({ ...criteria, arrival_id: "SFO" }), null);
});
test("unknown, paid and incomplete account data fail closed", () => {
  const a = {
    account_status: "Active",
    plan_id: "free",
    plan_monthly_price: 0,
    searches_per_month: 250,
    plan_searches_left: 140,
    this_hour_searches: 2,
    account_rate_limit_per_hour: 50,
    plan_renewal_date: "2099-01-02",
  };
  assert.equal(allowance(a).hour_left, 48);
  for (const override of [
    { plan_monthly_price: 1 },
    { extra_credits: 1 },
    { plan_name: "Paid" },
    { plan_name: "Free Plan", plan_id: "pro" },
    { plan_renewal_date: "2099-02-31" },
    { plan_id: "other" },
    { plan_searches_left: null },
    { this_hour_searches: undefined },
    { plan_renewal_date: "" },
  ])
    assert.equal(allowance({ ...a, ...override }), null);
});
test("valid offers from both result groups compete, missing or mismatched fares never become zero", () => {
  const c = normalize(criteria);
  const offer = {
    price: 120.25,
    flights: [
      {
        departure_airport: { id: "SFO" },
        arrival_airport: { id: "LAX" },
        airline: "Test",
      },
    ],
  };
  const result = {
    search_metadata: { status: "Success" },
    search_parameters: parameters(c),
    best_flights: [{ ...offer, price: 148 }],
    other_flights: [{}, offer],
  };
  assert.equal(parseFare(result, c, minorUnits).amount, 12025);
  for (const override of [
    { error: "rate limit" },
    { search_parameters: { ...parameters(c), currency: "EUR" } },
    { search_metadata: { status: "Processing" } },
    { best_flights: [], other_flights: [{ ...offer, price: null }] },
  ])
    assert.equal(parseFare({ ...result, ...override }, c, minorUnits), null);
});

export async function exerciseFlights(page, owner, origin, path, other) {
  const url = origin + path + "/flights";
  const job = origin + "/api/jobs/flights";
  assert.equal((await page.request.get(job)).status(), 405);
  assert.equal(
    (
      await page.request.post(job, {
        headers: { Authorization: "Bearer invalid" },
      })
    ).status(),
    401,
  );
  assert.equal(
    (
      await page.request.post(origin + path + "/flight-tracker", {
        headers: { Origin: origin },
        form: { action: "x".repeat(33000) },
      })
    ).status(),
    413,
  );
  assert.equal(
    (await page.request.post(origin + "/api/jobs/flights")).status(),
    401,
  );
  await page.goto(url);
  await page.getByText(/Tracking is disabled/).waitFor();
  await page.getByRole("button", { name: "Track a flight" }).click();
  const dialog = page.getByRole("dialog");
  const field = (name) => dialog.locator('[name="' + name + '"]');
  for (const [name, value] of Object.entries({ ...criteria, target: "250" })) {
    const el = field(name);
    if (["travel_class", "currency", "stops"].includes(name))
      await el.selectOption(value.toUpperCase());
    else await el.fill(value);
  }
  await dialog.getByText("Save tracker").click();
  await page.getByRole("heading", { name: "SFO → LAX" }).waitFor();
  const btn = (name) => page.getByRole("button", { name, exact: true });
  assert.ok(await btn("Refresh").isDisabled());
  await page.reload();
  await page.getByText("No price yet").waitFor();
  await btn("Pause").click();
  await btn("Resume").click();
  await btn("Pause").waitFor();
  await btn("Edit").click();
  await field("target").fill("220");
  await dialog.getByText("Save changes").click();
  await page.getByText("USD 220.00").waitFor();
  const { data } = await owner
    .from("flight_trackers")
    .select()
    .eq("trip_id", path.split("/").pop())
    .single();
  assert.equal(data.criteria.include_airlines, "AA,UA");
  assert.equal(data.target_minor, 22000);
  assert.match(data.id, /^[a-f0-9-]{36}$/);
  // Isolated chart fixtures attached only to this disposable tracker.
  localSQL(`insert into public.flight_prices(tracker_id,baseline,observed_at,amount_minor,previous_minor,details)
 select id,baseline,clock_timestamp()-interval '1 day',30000,null,'{"stops":0}' from public.flight_trackers where id='${data.id}';
 insert into public.flight_prices(tracker_id,baseline,observed_at,amount_minor,previous_minor,details)
 select id,baseline,clock_timestamp(),21000,30000,'{"airlines":"Test carrier","stops":0,"duration":83}' from public.flight_trackers where id='${data.id}';
 update public.flight_trackers set checked_at=clock_timestamp() where id='${data.id}';`);
  const member = (await other.auth.getUser()).data.user.id;
  const membership = { trip_id: data.trip_id, user_id: member };
  const visible = async (table, column) => {
    const result = await other.from(table).select("*").eq(column, data.id);
    assert.ifError(result.error);
    return result.data.length;
  };
  assert.equal(await visible("flight_trackers", "id"), 0);
  assert.equal(await visible("flight_prices", "tracker_id"), 0);
  await invite(owner, other, membership.trip_id);
  assert.equal(await visible("flight_prices", "tracker_id"), 2);
  assert.equal(await visible("flight_follows", "tracker_id"), 0);
  const mutation = {
    trip: data.trip_id,
    watch: data.id,
    expected: data.revision,
  };
  assert.ok(
    (await other.rpc("manage_flight", { ...mutation, action: "pause" })).error,
  );
  assert.ifError(
    (await other.rpc("manage_flight", { ...mutation, action: "follow" })).error,
  );
  const drops = async () => {
    const { error, data } = await other.rpc("flight_drops");
    assert.ifError(error);
    return data;
  };
  assert.deepEqual(await drops(), []);
  await changeMember(owner, membership.trip_id, membership.user_id);
  assert.deepEqual(await drops(), []);
  assert.equal(await visible("flight_follows", "tracker_id"), 0);
  assert.equal(await visible("flight_prices", "tracker_id"), 0);
  assert.ok(
    (await other.rpc("manage_flight", { ...mutation, action: "follow" })).error,
  );
  await page.reload();
  await page.getByText("Flight price drops (1)").waitFor();
  await page.getByText("Latest · Stale").waitFor();
  await page.locator(".recharts-line").first().waitFor({ state: "attached" });
  await btn("Mark read").click();
  await page.getByText("Flight price drops (1)").waitFor({ state: "detached" });
  await btn("Mute alerts").click();
  await btn("Enable alerts").waitFor();
  assert.equal(
    (
      await page.request.post(origin + path + "/flight-tracker", {
        headers: { Origin: origin },
        form: {
          watch: data.id,
          revision: String(data.revision),
          action: "refresh",
        },
      })
    ).status(),
    200,
  );
  await btn("Delete").click();
  await dialog.getByRole("button", { name: "Delete tracker" }).click();
  await page.getByText("No tracked flights yet").waitFor();
  await page.goto(origin + path);
}
