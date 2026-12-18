import { auditMobile, saveAndCheckRemoval } from "./mobile.mjs";
import { issue, changeMember } from "./collaboration.mjs";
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
  const base = origin + "/trips/" + privateTrip.id;
  assert.equal((await page.request.get(base + "/updates")).status(), 403);
  const snapshot = async () =>
    page.request.post(base + "/snapshot", {
      headers: { Origin: origin },
      form: { action: "read", itinerary: "1" },
    });
  assert.equal((await snapshot()).status(), 403);
  const { secret } = await issue(other, privateTrip.id);
  await page.goto(origin + "/join#" + secret);
  await button("Join trip");
  await page.waitForURL(base);
  await page.getByRole("heading", { name: "Restricted" }).waitFor();
  await page
    .getByRole("button", { name: "Live updates", exact: true })
    .waitFor({ timeout: 15000 });
  assert.ifError(
    (
      await other
        .from("trips")
        .update({ title: "Live trip" })
        .eq("id", privateTrip.id)
    ).error,
  );
  await page
    .getByRole("heading", { name: "Live trip" })
    .waitFor({ timeout: 12000 });
  assert.equal(
    (
      await page.request.post(base + "/membership", {
        headers: { Origin: origin },
        form: { action: "invite", role: "editor" },
      })
    ).status(),
    403,
  );
  assert.equal(await page.getByText("Edit trip").count(), 0);
  assert.equal(await request("edit"), 403);
  await changeMember(other, privateTrip.id, actor, "editor");
  await page.getByText(/You \(editor\)/).waitFor({ timeout: 12000 });
  assert.equal(await request("edit"), 403);
  assert.equal(await request("archive"), 403);
  assert.equal(await request("delete"), 403);
  await link("Open itinerary");
  await page
    .getByRole("button", { name: "Add activity", exact: true })
    .waitFor();
  const change = async (title, expected_revision, item = privateTrip.id) => {
    const { data, error } = await other.rpc("change_activity", {
      target: privateTrip.id,
      item,
      operation: item === privateTrip.id ? "create" : "edit",
      expected_revision,
      payload: { title, category: "Attraction", day: privateTrip.start_date },
    });
    assert.ifError(error);
    return data;
  };
  const activity = await change("Gallery", 2);
  const row = page.locator("li[data-slot]").filter({ hasText: "Gallery" });
  await row.locator("summary").click();
  await row.getByText("Edit", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  const draft = dialog.locator('[name="title"]');
  await draft.fill("Unsaved edit");
  await change("Museum", 3, activity);
  await page.getByText(/Changes available/).waitFor();
  assert.equal(await draft.inputValue(), "Unsaved edit");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await dialog.getByText(/This itinerary changed/).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "Museum", exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Live updates", exact: true })
    .waitFor({ timeout: 15000 });
  const verifyRemoval = await saveAndCheckRemoval(page, origin, privateTrip.id);
  await changeMember(other, privateTrip.id, actor);
  await page.waitForURL(origin + "/trips", { timeout: 12000 });
  await verifyRemoval();
  assert.equal(await request("duplicate"), 403);
  assert.equal((await snapshot()).status(), 403);
  await other.from("trips").delete().eq("id", privateTrip.id);
  await page.goto(origin + path);
  await auditMobile(page, origin, path);
  await screenshot("trip-mobile");
  await exerciseFlights(page, owner, origin, path, other);
  await exerciseBookings(page, owner, origin, path, other, bytes, fits);
  await exerciseExpenses(page, owner, origin, path, other, bytes, fits);
  for (const section of ["members"]) {
    await page.goto(origin + path + "/" + section);
    await page
      .getByText(section === "members" ? "Test traveler (you)" : /is planned/)
      .waitFor();
    await button("Create link");
    const generated = page.getByLabel("Invitation link");
    await generated.waitFor();
    assert.ok((await generated.inputValue()).startsWith(origin + "/join#"));
    await fits();
    page.once("dialog", (d) => d.accept());
    await button("Revoke");
    await generated.waitFor({ state: "detached" });
    await button("Create link");
    const token = (await generated.inputValue()).split("#")[1];
    const result = await other.rpc("accept_invitation", { secret: token });
    assert.ifError(result.error);
    assert.equal(result.data, id);
    const promote = page.getByRole("button", { name: /^Make editor/ });
    await promote.waitFor();
    await fits();
    page.once("dialog", (d) => d.accept());
    await promote.click();
    await page.getByRole("button", { name: /^Make viewer/ }).waitFor();
    const remove = page.getByRole("button", { name: /^Remove / });
    page.once("dialog", (d) => d.accept());
    await remove.click();
    await remove.waitFor({ state: "detached" });
    assert.deepEqual(
      (await other.from("trips").select("id").eq("id", id)).data,
      [],
    );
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
