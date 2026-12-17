import assert from "node:assert/strict";
import process from "node:process";
import sharp from "sharp";
import { exerciseFlights } from "./flights.mjs";
import { exerciseBookings } from "./bookings.mjs";
import { exerciseExpenses } from "./expenses.mjs";

export async function exerciseTrips(page, owner, origin, other) {
  page.setDefaultTimeout(6000);
  const link = (name) => page.getByRole("link", { name, exact: true }).click();
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const field = (name) => page.locator('[name="' + name + '"]');
  const fits = async () =>
    assert.ok(
      await page.evaluate(
        () =>
          globalThis.document.documentElement.scrollWidth <=
          globalThis.innerWidth,
      ),
    );
  const posted = async (name) => {
    const navigation = page.waitForNavigation();
    const response = page.waitForResponse(
      (r) => r.url() === origin + "/trips/manage",
    );
    await button(name);
    const result = await response;
    assert.equal(result.status(), 200);
    await navigation;
    return page.url().slice(origin.length);
  };
  const screenshot = async (name) => {
    await page.locator("main h1").waitFor();
    await page.evaluate(() => globalThis.document.fonts.ready);
    if (process.env.TEST_SCREENSHOT)
      await page.screenshot({ path: ".next/" + name + ".png", fullPage: true });
  };
  await link("New trip");
  await field("title").fill("Spring break");
  await field("place").fill("Tokyo");
  await button("Add destination");
  await field("place").nth(1).fill("Kyoto");
  await field("start_date").fill("2099-04-05");
  await field("end_date").fill("2099-04-02");
  await field("time_zone").selectOption("Asia/Tokyo");
  await field("currency").selectOption("JPY");
  await field("budget").fill("250000");
  await fits();
  await button("Create trip");
  await page.getByText("Enter a valid date range.").waitFor();
  await field("end_date").fill("2099-04-10");
  const bytes = await sharp({
    create: { width: 500, height: 200, channels: 3, background: "#00695f" },
  })
    .png()
    .toBuffer();
  await field("image").setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: bytes,
  });
  const path = await posted("Create trip");
  const id = path.split("/").pop();
  await page.getByText("Tokyo → Kyoto").waitFor();
  await page.getByText(/JPY.*250,000/).waitFor();
  await fits();
  const cover = await page.request.get(origin + path + "/cover");
  assert.equal(cover.headers()["content-type"], "image/jpeg");
  assert.equal((await globalThis.fetch(origin + path + "/cover")).status, 404);
  const stale = await page.request.post(origin + "/trips/manage", {
    headers: { Origin: origin },
    form: { action: "delete", id, revision: "0" },
  });
  assert.equal(stale.status(), 409);
  await link("Edit trip");
  await field("title").fill("Japan in spring");
  await button("Use color theme");
  await page.locator('label[title="Dusk"]').click();
  await posted("Save changes");
  const { data } = await owner.from("trips").select().eq("id", id).single();
  assert.equal(data.theme, "Dusk");
  assert.equal(data.cover, null);
  assert.equal(data.budget_minor, 250000);
  const actor = (await owner.auth.getUser()).data.user.id;
  const { data: privateTrip } = await other
    .from("trips")
    .insert({
      title: "Restricted",
      destination: "Vienna",
      time_zone: "Europe/Vienna",
      start_date: "2020-01-01",
      end_date: "2020-01-02",
    })
    .select()
    .single();
  const request = async (action) =>
    (
      await page.request.post(origin + "/trips/manage", {
        headers: { Origin: origin },
        form: { action, id: privateTrip.id, revision: "1" },
      })
    ).status();
  for (const action of ["edit", "archive", "restore", "delete", "duplicate"])
    assert.equal(await request(action), 403);
  await page.goto(origin + "/trips/" + privateTrip.id + "/members");
  await page.getByText("Trip unavailable").waitFor();
  const members = other.from("trip_members");
  assert.ok(
    !(
      await members.insert({
        trip_id: privateTrip.id,
        user_id: actor,
        role: "viewer",
      })
    ).error,
  );
  await page.goto(origin + "/trips?view=Past");
  await page.getByText("Restricted").click();
  await page.getByRole("heading", { name: "Restricted" }).waitFor();
  assert.equal(await page.getByText("Edit trip").count(), 0);
  assert.equal(await request("edit"), 403);
  assert.ok(
    !(await members.update({ role: "editor" }).eq("user_id", actor)).error,
  );
  assert.equal(await request("archive"), 403);
  assert.equal(await request("delete"), 403);
  assert.ok(!(await members.delete().eq("user_id", actor)).error);
  assert.equal(await request("duplicate"), 403);
  await other.from("trips").delete().eq("id", privateTrip.id);
  await page.goto(origin + path);
  await screenshot("trip-mobile");
  await exerciseFlights(page, owner, origin, path, other);
  await exerciseBookings(page, owner, origin, path, other, bytes, fits);
  await exerciseExpenses(page, owner, origin, path, other, bytes, fits);
  for (const section of ["members"]) {
    await page.goto(origin + path + "/" + section);
    await page
      .getByText(section === "members" ? "Test traveler (you)" : /is planned/)
      .waitFor();
    await fits();
  }
  await page.setViewportSize({ width: 1280, height: 840 });
  await page.goto(origin + path);
  await page.getByRole("button", { name: "Use light mode" }).click();
  await page.waitForSelector("html:not(.dark)");
  await screenshot("trip-desktop");
  const copy = await posted("Duplicate");
  assert.notEqual(copy, path);
  await page.getByText("Copy of Japan in spring").waitFor();
  await button("Archive");
  await button("Cancel");
  await button("Archive");
  await posted("Archive trip");
  await page.getByText("Copy of Japan in spring").click();
  await posted("Restore");
  await page.goto(origin + "/trips?view=Upcoming");
  await screenshot("trip-list");
  await page.getByText("Copy of Japan in spring").click();
  await button("Delete");
  await button("Cancel");
  await button("Delete");
  await posted("Delete trip");
  await page.goto(origin + copy);
  await page.getByText("Trip unavailable").waitFor();
  assert.equal((await owner.from("trips").select("id")).data.length, 1);
  const today = new Date().toISOString().slice(0, 10);
  assert.ok(
    !(
      await owner
        .from("trips")
        .update({ start_date: today, end_date: today, time_zone: "UTC" })
        .eq("id", id)
    ).error,
  );
  await page.goto(origin + "/trips?view=Ongoing");
  await page.getByText("Japan in spring").waitFor();
  await page.goto(origin + path);
  await button("Delete");
  await posted("Delete trip");
  await page.getByText("No trips yet").waitFor();
}
