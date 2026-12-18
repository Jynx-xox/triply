import { saveAndCheckRemoval, touchMove } from "./mobile.mjs";
import { invite, changeMember } from "./collaboration.mjs";
import assert from "node:assert/strict";
import process from "node:process";
import { conflicts } from "../src/features/itinerary/model.ts";

function success({ data, error }) {
  assert.ok(!error, error?.message);
  return data;
}

const trip = {
  title: "Itinerary test",
  time_zone: "America/New_York",
  destination: "New York",
  start_date: "2027-03-13",
  end_date: "2027-03-15",
};

export async function checkItinerary(owner, editor, outsider) {
  const db = owner.db;
  const { id } = success(await db.from("trips").insert(trip).select().single());
  await invite(db, editor.db, id);
  const change = (actor, revision, operation, payload = {}, item = id) =>
    actor.db.rpc("change_activity", {
      target: id,
      expected_revision: revision,
      operation,
      payload,
      item,
    });
  const rows = async (actor) =>
    success(
      await actor.db
        .from("activities")
        .select()
        .eq("trip_id", id)
        .order("day")
        .order("position"),
    );
  const entry = {
    title: "Travel",
    category: "Transportation",
    day: "2027-03-13",
    start_time: "23:00",
    end_time: "03:30",
  };
  for (const actor of [editor, outsider]) {
    assert.equal(
      (await change(actor, 1, "create", entry)).error?.code,
      "42501",
    );
  }
  const first = success(await change(owner, 1, "create", entry));
  assert.deepEqual(await rows(outsider), []);
  const [saved] = await rows(editor);
  assert.equal(
    (Date.parse(saved.ends_at) - Date.parse(saved.starts_at)) / 60000,
    210,
  );
  assert.ok(
    (await editor.db.from("activities").delete().eq("id", first)).error,
  );
  await changeMember(db, id, editor.id, "editor");
  const next = {
    title: "Meet",
    category: "General",
    day: "2027-03-14",
    start_time: "02:15",
    duration_minutes: 30,
  };
  assert.equal((await change(editor, 2, "create", next)).error?.code, "22008");
  next.start_time = "03:15";
  const race = await Promise.all([
    change(editor, 2, "create", next),
    change(owner, 2, "create", next),
  ]);
  assert.equal(race.filter((r) => r.error?.code === "40001").length, 1);
  const second = success(race.find((r) => !r.error));
  assert.equal(conflicts(await rows(editor)).size, 2);
  success(
    await change(editor, 3, "move", { day: entry.day, position: 1 }, second),
  );
  assert.deepEqual(
    (await rows(owner)).map((a) => a.id),
    [second, first],
  );
  success(await change(owner, 4, "duplicate", {}, second));
  assert.deepEqual(
    (await rows(owner)).map((a) => a.position),
    [1, 2, 3],
  );
  const history = success(
    await editor.db.from("trip_history").select("summary").eq("trip_id", id),
  );
  assert.equal(
    history.filter((e) => e.summary.includes("an activity")).length,
    4,
  );
  assert.ok(history.some((e) => e.summary === "moved an activity · Meet"));
  await changeMember(db, id, editor.id);
  assert.deepEqual(await rows(editor), []);
  assert.equal(
    (await change(editor, 5, "delete", {}, first)).error?.code,
    "42501",
  );
  success(
    await db.from("trips").update({ start_date: "2027-03-14" }).eq("id", id),
  );
  const displaced = await rows(owner);
  assert.equal(displaced.length, 3);
  assert.ok(displaced.every((a) => !a.day && !a.starts_at));
  success(await db.from("trips").delete().eq("id", id));
}

export async function exerciseItinerary(page, db, origin, login) {
  const { id } = success(
    await db
      .from("trips")
      .insert({ ...trip, start_date: "2099-04-05", end_date: "2099-04-07" })
      .select()
      .single(),
  );
  const url = origin + "/trips/" + id + "/itinerary";
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const modal = page.getByRole("dialog");
  const field = (name) => modal.locator('[name="' + name + '"]');
  const row = (title) =>
    page
      .locator("li[data-slot]")
      .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  const day = (value) => page.locator('section[data-drop-day="' + value + '"]');
  const first = "2099-04-05",
    second = "2099-04-06";
  const save = async (trigger) => {
    const response = page.waitForResponse(
      (r) => r.url().endsWith("/activities") && r.request().method() === "POST",
    );
    await trigger();
    const r = await response;
    assert.equal(r.status(), 200);
    await modal.waitFor({ state: "hidden" });
    await page
      .getByText("Itinerary saved", { exact: true })
      .waitFor({ state: "attached" });
  };
  const submit = (name) =>
    save(() => modal.getByRole("button", { name, exact: true }).click());
  const tileOrigins = new Set();
  await page.route("https://tile.openstreetmap.org/**", (route) => {
    tileOrigins.add(route.request().headers().referer);
    return route.abort();
  });
  await page.goto(origin + "/trips/" + id);
  await page.getByText("Open itinerary").click();
  await day(first).waitFor();
  assert.equal(await page.locator("section[data-drop-day]").count(), 4);
  await btn("Add activity").click();
  await field("title").fill("Museum");
  await field("category").selectOption("Attraction");
  await field("description").fill("Exhibits");
  await field("start_time").fill("09:00");
  await field("end_time").fill("11:00");
  await field("cost").fill("12.50");
  await field("website").fill("https://example.org");
  await field("notes").fill("North entrance");
  await field("address").fill("Gallery");
  assert.equal(tileOrigins.size, 0);
  await btn("Pick on map").click();
  await modal
    .locator(".leaflet-container")
    .click({ position: { x: 170, y: 110 } });
  assert.ok(await field("latitude").inputValue());
  await field("latitude").fill("40.78");
  await field("longitude").fill("-73.96");
  await submit("Add activity");
  await row("Museum").waitFor();
  assert.deepEqual([...tileOrigins], [origin + "/"]);
  await btn("Add activity").click();
  await field("title").fill("Lunch");
  await field("category").selectOption("Restaurant");
  await field("start_time").fill("10:15");
  await btn("Use duration").click();
  await field("duration_minutes").fill("45");
  await submit("Add activity");
  await row("Lunch").getByText("Overlaps").waitFor();
  if (process.env.TEST_SCREENSHOT)
    await page.screenshot({ path: ".next/itinerary.png" });
  await row("Lunch").locator("summary").click();
  await row("Lunch").getByText("Edit", { exact: true }).click();
  await field("title").fill("Brunch");
  await submit("Save changes");
  await row("Brunch").waitFor();
  await save(() => row("Brunch").getByText("Duplicate").click());
  await row("Copy of Brunch").waitFor();
  await btn("Move Copy of Brunch").press("Enter");
  await field("day").fill("");
  await submit("Move activity");
  await day("").getByRole("heading", { name: "Copy of Brunch" }).waitFor();
  await page.reload();
  await row("Museum").waitFor();
  async function drag(name, target) {
    const handle = btn("Move " + name);
    await handle.scrollIntoViewIfNeeded();
    const from = await handle.boundingBox(),
      to = await target.boundingBox();
    await page.mouse.move(from.x + 20, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(to.x + 35, to.y + 6, { steps: 12 });
    await page.mouse.up();
  }
  await save(() => drag("Brunch", row("Museum")));
  assert.equal(await day(first).locator("h3").first().textContent(), "Brunch");
  await page.setViewportSize({ width: 390, height: 850 });
  await save(() => touchMove(page, btn("Move Museum"), day(second)));
  await day(second).getByRole("heading", { name: "Museum" }).waitFor();
  await btn("Calendar").click();
  await page.locator('button[data-drop-day="' + second + '"]').click();
  await row("Museum").waitFor();
  await page.getByRole("searchbox").fill("North entrance");
  await page.getByLabel("Filter category").selectOption("Attraction");
  await page.getByText("1 matching activity").waitFor();
  await btn("Clear").click();
  await btn("Map").click();
  await page.getByText(/Map tiles unavailable/).waitFor();
  await page
    .locator(
      '.leaflet-control-attribution a[href*="openstreetmap.org/copyright"]',
    )
    .waitFor();
  assert.ok(
    (
      await page.getByRole("link", { name: "Museum ↗" }).getAttribute("href")
    ).includes("40.78"),
  );
  const cleared = await saveAndCheckRemoval(page, origin, id);
  await page.getByText("Sign out").click();
  await page.waitForURL("**/login?notice=signedout");
  await cleared();
  await login();
  await page.goto(url);
  await day(second).getByRole("heading", { name: "Museum" }).waitFor();
  await page.setViewportSize({ width: 320, height: 700 });
  await row("Museum").locator("summary").click();
  await row("Museum").getByText("North entrance", { exact: false }).waitFor();
  assert.ok(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth <=
        globalThis.innerWidth,
    ),
  );
  if (process.env.TEST_SCREENSHOT)
    await page.screenshot({
      path: ".next/itinerary-mobile.png",
      fullPage: true,
    });
  await row("Museum").getByText("Delete").click();
  await submit("Delete activity");
  await page.reload();
  await row("Brunch").waitFor();
  assert.equal(await row("Museum").count(), 0);
  success(await db.from("trips").delete().eq("id", id));
}
