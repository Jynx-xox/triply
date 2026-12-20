import { auditMobile, layoutIssues } from "./mobile.mjs";
import {
  issue,
  invite,
  changeMember,
  checkCollaboration,
} from "./collaboration.mjs";
import { localSQL } from "./flights.mjs";
import { test } from "node:test";
import { spawn } from "node:child_process";
import process from "node:process";
import { URL } from "node:url";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright-core";
import { exerciseTrips } from "./trips.mjs";
import { checkItinerary, exerciseItinerary } from "./itinerary.mjs";
import { phase, minorUnits } from "../src/features/trips/model.ts";

test("local calendar boundaries and exact currency amounts", () => {
  const now = new Date("2027-01-01T01:00:00Z");
  const day = {
    start_date: "2027-01-01",
    end_date: "2027-01-01",
    archived_at: null,
  };
  assert.equal(
    phase({ ...day, time_zone: "America/Los_Angeles" }, now),
    "Upcoming",
  );
  assert.equal(phase({ ...day, time_zone: "Asia/Tokyo" }, now), "Ongoing");
  assert.equal(
    phase({ ...day, time_zone: "UTC" }, new Date("2027-01-02T00:00:00Z")),
    "Past",
  );
  assert.equal(minorUnits("1.15", "USD"), 115);
  assert.equal(minorUnits("1.123", "KWD"), 1123);
  assert.ok(Number.isNaN(minorUnits("1.25", "JPY")));
  assert.equal(minorUnits("0", "JPY"), 0);
  assert.equal(minorUnits("", "USD"), null);
});

const url = process.env.SUPABASE_URL;
const { fetch } = globalThis;
const key = process.env.SUPABASE_PUBLISHABLE_KEY;
const origin = process.env.APP_ORIGIN;
assert.ok(
  !process.env.SERPAPI_API_KEY && !process.env.TRAVEL_JOB_SECRET,
  "Run integration tests without external pricing credentials",
);
assert.ok(
  url === "http://127.0.0.1:54321" &&
    origin === "http://localhost:3000" &&
    key?.startsWith("sb_publishable_"),
  "Local Supabase and localhost:3000 are required",
);

const mailbox = "http://127.0.0.1:54324/api/v1";
const emailAddress = () => randomUUID() + "@example.com";
const password = randomUUID() + "Az1!";
const client = () =>
  createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

async function linkFor(email, subject) {
  for (let retry = 0; retry < 30; retry++) {
    const { messages } = await (await fetch(mailbox + "/messages")).json();
    const mail = messages.find(
      (m) =>
        m.To.some((t) => t.Address === email) && m.Subject.includes(subject),
    );
    if (mail) {
      const body = await (await fetch(mailbox + "/message/" + mail.ID)).json();
      const href = body.HTML.match(/href="([^"]+)"/)?.[1];
      assert.ok(href, "Expected a link in the local email");
      const link = new URL(href.replaceAll("&amp;", "&"));
      assert.ok(
        ["http://localhost:54321", url].includes(link.origin) &&
          link.pathname === "/auth/v1/verify",
        "Expected local confirmation URL",
      );
      return link.href;
    }
    await wait(200);
  }
  assert.fail("Local email did not arrive");
}

function success(result) {
  assert.ok(!result.error, result.error?.code || "Request failed");
  return result.data;
}

async function account() {
  const db = client();
  const email = emailAddress();
  success(await db.auth.signUp({ email, password }));
  const verified = await fetch(await linkFor(email, "Confirm"), {
    redirect: "manual",
  });
  assert.ok([302, 303].includes(verified.status));
  const { user } = success(
    await db.auth.signInWithPassword({ email, password }),
  );
  return { db, id: user.id };
}

test("real Auth and PostgREST enforce profile and trip policies", async () => {
  const [owner, editor, viewer, other] = await Promise.all(
    Array.from({ length: 4 }, account),
  );
  const trip = {
    title: "Test",
    destination: "Tokyo",
    time_zone: "Asia/Tokyo",
    start_date: "2027-04-01",
    end_date: "2027-04-03",
  };
  assert.ok(
    (await owner.db.from("trips").insert({ ...trip, owner_id: other.id }))
      .error,
  );
  const { id, owner_id } = success(
    await owner.db.from("trips").insert(trip).select().single(),
  );
  assert.equal(owner_id, owner.id);
  const members = owner.db.from("trip_members");
  assert.equal(
    success(
      await other.db.rpc("copy_trip", { source_id: id, expected_revision: 1 }),
    ),
    null,
  );
  assert.deepEqual(
    success(await other.db.rpc("trip_roster", { target: id })),
    [],
  );
  await invite(owner.db, editor.db, id, "editor");
  await invite(owner.db, viewer.db, id);
  await checkCollaboration(
    id,
    owner,
    editor,
    viewer,
    other,
    client(),
    localSQL,
  );
  assert.equal(
    success(await viewer.db.from("trip_members").select().eq("trip_id", id))
      .length,
    3,
  );
  assert.ok((await client().from("trips").select()).error);
  assert.deepEqual(
    success(await other.db.from("trips").select().eq("id", id)),
    [],
  );
  assert.deepEqual(
    success(await other.db.from("trip_members").select().eq("trip_id", id)),
    [],
  );
  assert.deepEqual(
    success(await viewer.db.from("profiles").select().eq("id", owner.id)),
    [],
  );
  assert.deepEqual(
    success(
      await other.db
        .from("profiles")
        .update({ display_name: "Forbidden" })
        .eq("id", owner.id)
        .select(),
    ),
    [],
  );
  assert.ok(
    (
      await other.db
        .from("trip_members")
        .insert({ trip_id: id, user_id: other.id, role: "editor" })
    ).error,
  );
  for (const actor of [other, viewer, editor]) {
    assert.deepEqual(
      success(
        await actor.db
          .from("trips")
          .update({ title: "Forbidden" })
          .eq("id", id)
          .select(),
      ),
      [],
    );
  }
  assert.ok(
    (
      await editor.db
        .from("trip_members")
        .update({ role: "owner" })
        .eq("user_id", editor.id)
    ).error,
  );
  assert.ok((await members.delete().eq("user_id", owner.id)).error);
  assert.ok(
    (await members.update({ role: "owner" }).eq("user_id", editor.id)).error,
  );
  assert.ok(
    (await editor.db.from("trips").update({ owner_id: editor.id }).eq("id", id))
      .error,
  );
  assert.deepEqual(
    success(await editor.db.from("trips").delete().eq("id", id).select()),
    [],
  );
  assert.deepEqual(
    success(
      await editor.db
        .from("trips")
        .update({ archived_at: new Date().toISOString() })
        .eq("id", id)
        .select(),
    ),
    [],
  );
  success(
    await owner.db
      .from("trips")
      .update({ title: "Updated" })
      .eq("id", id)
      .select()
      .single(),
  );
  assert.equal(
    success(await viewer.db.from("trips").select().eq("id", id).single()).title,
    "Updated",
  );
  await changeMember(owner.db, id, editor.id);
  assert.deepEqual(
    success(await editor.db.from("trips").select().eq("id", id)),
    [],
  );
  assert.deepEqual(
    success(
      await editor.db
        .from("trips")
        .update({ title: "Revoked" })
        .eq("id", id)
        .select(),
    ),
    [],
  );
  success(await owner.db.from("trips").delete().eq("id", id).select().single());
});

test("itinerary writes are authorized, ordered and time-zone aware", async () => {
  await checkItinerary(await account(), await account(), await account());
});

test("browser authentication, trip and itinerary lifecycle", async (t) => {
  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1"],
    {
      windowsHide: true,
      env: { ...process.env, TRIPLY_REALTIME: "1" },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  t.after(() => server.kill());
  for await (const chunk of server.stdout.iterator({
    destroyOnReturn: false,
  })) {
    if (chunk.toString().includes("Ready")) break;
  }
  assert.equal(
    server.exitCode,
    null,
    "The production server must be able to use port 3000",
  );
  const browser = await chromium.launch({
    executablePath: process.env.TEST_CHROMIUM,
  });
  t.after(() => browser.close());
  const email = emailAddress();
  let page = await (
    await browser.newContext({ viewport: { width: 1280, height: 820 } })
  ).newPage();
  async function submit(fields, path) {
    for (const [name, value] of Object.entries(fields))
      await page.locator("#" + name).fill(value);
    await Promise.all([
      page.waitForNavigation(),
      page.locator("form:has(input) button:not([type=button])").click(),
    ]);
    assert.equal(
      new URL(page.url()).pathname,
      path,
      "Unexpected result " + new URL(page.url()).search,
    );
  }
  t.after(() => assert.deepEqual(layoutIssues, []));
  await auditMobile(page, origin);
  const login = await page.request.get(origin + "/login");
  assert.equal(login.headers()["x-content-type-options"], "nosniff");
  assert.match(
    login.headers()["content-security-policy"],
    /frame-ancestors 'none'/,
  );
  assert.match(
    (await page.request.get(origin + "/offline.html")).headers()[
      "content-security-policy"
    ],
    /default-src 'self'/,
  );
  assert.equal(
    (
      await page.request.post(origin + "/auth/login", {
        headers: { Origin: origin },
        form: { email: "x".repeat(17000) },
      })
    ).status(),
    413,
  );
  await page.goto(origin + "/settings");
  await page.waitForURL(origin + "/login", { timeout: 5000 });
  const denied = await page.request.post(origin + "/auth/settings", {
    headers: { Origin: origin },
    form: { display_name: "Unauthorized" },
    maxRedirects: 0,
  });
  assert.equal(denied.status(), 303);
  assert.equal(denied.headers().location, origin + "/login");
  if (process.env.TEST_SCREENSHOT)
    await page.screenshot({ path: ".next/login.png" });
  await page.goto(origin + "/register");
  await submit({ email, password }, "/confirm");
  assert.equal(await page.locator("form").count(), 0);
  await page.goto(await linkFor(email, "Confirm"));
  await page.waitForURL(origin + "/trips", { timeout: 6000 });
  const deniedReset = await page.request.post(origin + "/auth/reset", {
    headers: { Origin: origin },
    form: { password, repeat: password },
    maxRedirects: 0,
  });
  assert.equal(
    deniedReset.headers().location,
    origin + "/forgot?notice=expired",
  );
  await page.getByText("No trips yet").waitFor();
  const cookies = (await page.context().cookies()).filter((c) =>
    c.name.startsWith("sb-"),
  );
  assert.ok(
    cookies.length &&
      cookies.every((c) => c.httpOnly && c.expires > Date.now() / 1000),
  );
  await page.context().close();
  page = await (
    await browser.newContext({
      hasTouch: true,
      viewport: { width: 320, height: 680 },
    })
  ).newPage();
  await page.context().addCookies(cookies);
  const response = await page.goto(origin + "/settings");
  assert.match(response.headers()["cache-control"], /no-store/);
  assert.ok(!(await response.text()).includes(key));
  assert.equal(page.url(), origin + "/settings");
  assert.ok(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth <=
        globalThis.innerWidth,
    ),
  );
  await page.locator("form:has(input)").evaluate((form) => {
    const input = globalThis.document.createElement("input");
    input.type = "hidden";
    input.name = "user_id";
    input.value = globalThis.crypto.randomUUID();
    form.append(input);
  });
  await submit({ display_name: "Test traveler" }, "/settings");
  await page.reload();
  assert.equal(
    await page.locator("#display_name").inputValue(),
    "Test traveler",
  );
  await page.getByRole("button", { name: "Use dark mode" }).click();
  await page.waitForSelector("html.dark");
  await page.reload();
  await page.waitForSelector("html.dark");
  await page.getByText("Sign out").click();
  await page.waitForURL("**/login?notice=signedout");
  await page.goto(origin + "/trips");
  await page.waitForURL(origin + "/login", { timeout: 5000 });
  await submit({ email, password: "incorrect" }, "/login");
  assert.ok(page.url().endsWith("notice=invalid"));
  await page.goto(origin + "/forgot");
  await submit({ email }, "/check-email");
  assert.equal(await page.locator("form").count(), 0);
  await page.goto(await linkFor(email, "Reset"));
  await page.waitForURL(origin + "/reset", { timeout: 6000 });
  const updated = randomUUID() + "Zz1!";
  await submit(
    {
      password: updated,
      repeat: updated,
    },
    "/login",
  );
  await submit({ email, password }, "/login");
  const other = (await account()).db;
  const { id } = success(
    await other
      .from("trips")
      .insert({
        title: "Invitation test",
        destination: "Kyoto",
        time_zone: "Asia/Tokyo",
        start_date: "2099-03-01",
        end_date: "2099-03-02",
      })
      .select("id")
      .single(),
  );
  const { secret } = await issue(other, id);
  await page.goto(origin + "/join#" + secret);
  await page.getByRole("button", { name: "Sign in to join" }).click();
  await page.waitForURL(origin + "/login");
  assert.ok(
    (await page.context().cookies()).some(
      (c) => c.name === "triply-invite" && c.httpOnly,
    ),
  );
  await submit({ email, password: updated }, "/join");
  await page.getByRole("button", { name: "Join trip" }).click();
  await page.waitForURL(origin + "/trips/" + id);
  assert.ok(
    !(await page.context().cookies()).some((c) => c.name === "triply-invite"),
  );
  await page.goto(origin + "/trips/" + id + "/members");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Leave trip" }).click();
  await page.waitForURL(origin + "/trips");
  success(await other.from("trips").delete().eq("id", id));
  const owner = client();
  success(await owner.auth.signInWithPassword({ email, password: updated }));
  await exerciseTrips(page, owner, origin, other);
  await exerciseItinerary(page, owner, origin, async () =>
    submit({ email, password: updated }, "/trips"),
  );
  assert.equal(
    (
      await page.request.post(origin + "/auth/logout", {
        headers: { Origin: "https://example.invalid" },
        form: {},
      })
    ).status(),
    403,
  );
});
