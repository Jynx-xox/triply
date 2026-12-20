import assert from "node:assert/strict";
import process from "node:process";
import { readFile } from "node:fs/promises";
import { URL } from "node:url";

export const layoutIssues = [];
export async function auditMobile(page, origin, path) {
  const issuesFound = [];
  const audit = await page.context().newPage();
  audit.setDefaultTimeout(9000);
  const routes = path
    ? [
        "/",
        "/settings",
        "/trips",
        "/trips/new",
        path,
        ...[
          "edit",
          "members",
          "flights",
          "accommodation",
          "reservations",
          "expenses",
          "itinerary",
        ].map((section) => path + "/" + section),
        "/offline.html",
        "/offline.html#" + path.split("/").pop(),
      ]
    : [
        "/",
        "/login",
        "/register",
        "/confirm",
        "/check-email",
        "/forgot",
        "/reset",
        "/join",
      ];
  try {
    for (const route of routes) {
      await audit.setViewportSize({ width: 320, height: 700 });
      const response = await audit.goto(origin + route);
      if (response)
        assert.ok(response.ok(), route + " returned " + response.status());
      if (route.startsWith("/offline"))
        await audit.getByText("Online", { exact: true }).waitFor();
      await audit.locator("main h1:visible").first().waitFor();
      await audit.evaluate(() => globalThis.document.fonts.ready);
      if (route === "/login" || route === "/trips") {
        await audit.keyboard.press("Tab");
        assert.equal(
          await audit.evaluate(() =>
            globalThis.document.activeElement.getAttribute("href"),
          ),
          "#main-content",
        );
        await audit.keyboard.press("Enter");
        await audit.locator("main:focus").waitFor();
        await audit.keyboard.press("Tab");
        assert.ok(await audit.locator("main :focus").count());
      }
      for (const [width, height] of [
        [320, 800],
        [390, 800],
        [667, 375],
        [768, 800],
        [1024, 360],
      ]) {
        await audit.setViewportSize({ width, height });
        const issues = await audit.evaluate(() => {
          const doc = globalThis.document;
          const targets = Array.from(
            doc.querySelectorAll("button,a,summary,select"),
          )
            .filter(
              (e) =>
                !e.classList.contains("sr-only") &&
                e.getBoundingClientRect().height > 0 &&
                e.getBoundingClientRect().height < 43 &&
                !e.closest("[hidden]"),
            )
            .map((e) => e.tagName + "." + e.className);
          return {
            overflow: Math.max(
              0,
              doc.documentElement.scrollWidth - globalThis.innerWidth,
            ),
            targets: globalThis.innerWidth < 768 ? targets : [],
          };
        });
        if (issues.overflow || issues.targets.length)
          issuesFound.push({ route, width, ...issues });
        if (
          process.env.TEST_SCREENSHOT &&
          width === 390 &&
          path &&
          [path, path + "/itinerary", path + "/expenses", "/trips"].includes(
            route,
          )
        ) {
          await audit.screenshot({
            path:
              ".next/audit-" +
              (route === path ? "overview" : route.split("/").pop()) +
              ".png",
            fullPage: true,
          });
        }
      }
    }
    layoutIssues.push(...issuesFound);
  } finally {
    await audit.close();
  }
}
async function stored(page) {
  return page.evaluate(async () => {
    const { readPlans } = await import("/offline/storage.js");
    return readPlans();
  });
}
export async function exerciseOffline(page, origin, path, owner) {
  const browser = page.context();
  const reader = await browser.newPage();
  reader.setDefaultTimeout(10000);
  const id = path.split("/").pop();
  const open = origin + "/offline.html#" + id;
  const btn = (name) => reader.getByRole("button", { name, exact: true });
  const manifest = await (
    await page.request.get(origin + "/manifest.webmanifest")
  ).json();
  assert.equal(manifest.display, "standalone");
  for (const icon of manifest.icons) {
    const image = await page.request.get(origin + icon.src);
    assert.ok(image.ok());
    assert.equal(image.headers()["content-type"], "image/png");
  }
  await reader.goto(origin + path);
  assert.equal(
    await reader.locator('link[rel="manifest"]').getAttribute("href"),
    "/manifest.webmanifest",
  );
  const cdp = await browser.newCDPSession(reader);
  const result = await cdp.send("Page.getAppManifest");
  assert.deepEqual(
    result.errors.filter((e) => e.critical),
    [],
  );
  await cdp.detach();
  await reader.getByRole("link", { name: "Offline, print & export" }).tap();
  await reader.waitForURL(open);
  await reader.waitForFunction(
    () => globalThis.navigator.serviceWorker.controller !== null,
  );
  assert.equal((await stored(reader)).length, 0);
  await btn("Download for offline use").tap();
  await reader
    .getByText("Saved for offline use.", { exact: true })
    .waitFor({ timeout: 5000 })
    .catch(async () =>
      assert.fail(
        "Download failed: " + (await reader.locator("#message").textContent()),
      ),
    );
  const [only] = await stored(reader);
  assert.ok(only.plan.activities.some((a) => a.title === "Check in"));
  assert.equal(only.plan.bookings, undefined);
  assert.ok(!JSON.stringify(only).includes("Station road"));
  await reader.getByLabel("Reservation summaries").check();
  await btn("Download for offline use").tap();
  await reader
    .locator("#plan")
    .getByText("Booked stay", { exact: true })
    .waitFor();
  const [saved] = await stored(reader);
  assert.ok(saved.plan.bookings.length);
  assert.doesNotMatch(
    JSON.stringify(saved),
    /Local booking|confirmation|\.png|notes|address":|website|sb_publishable|auth-token|documents/i,
  );
  await reader.evaluate(() => {
    globalThis.print = () => {
      globalThis.document.body.dataset.printed =
        globalThis.document.querySelector("#plan").textContent;
    };
  });
  await btn("Print itinerary").tap();
  await reader.waitForFunction(() =>
    globalThis.document.body.dataset.printed?.includes("Check in"),
  );
  const file = reader.waitForEvent("download");
  await btn("Export JSON").tap();
  const exported = await readFile(await (await file).path(), "utf8");
  assert.ok(
    JSON.parse(exported).bookings.some((b) => b.title === "Booked stay"),
  );
  assert.doesNotMatch(
    exported,
    /bookingIds|version|Local booking|ticket.png|auth-token/,
  );
  const assets = await reader.evaluate(async () => {
    const cache = await globalThis.caches.open("triply-shell-v1");
    return (await cache.keys()).map((r) => r.url);
  });
  assert.ok(
    assets.length > 3 &&
      assets.every((link) =>
        /^\/(offline[./]|triply-|apple-touch-icon|manifest\.)/.test(
          new URL(link).pathname,
        ),
      ),
  );
  await browser.setOffline(true);
  try {
    await reader.goto(origin + "/");
    await reader.getByText("Offline · Read only").waitFor();
    await reader.getByRole("link", { name: saved.plan.title }).tap();
    await reader.locator("#plan").getByText("Booked stay").waitFor();
    await reader.reload();
    await reader.locator("#plan").getByText("Check in").waitFor();
    await reader.getByText(/Saved on this device · Last synced/).waitFor();
    assert.equal(await btn("Refresh download").isVisible(), false);
    assert.equal(await reader.locator("input:visible").count(), 0);
    assert.equal(
      await reader.evaluate(
        () =>
          globalThis.document.documentElement.scrollWidth <=
          globalThis.innerWidth,
      ),
      true,
    );
  } finally {
    await browser.setOffline(false);
  }
  await btn("Refresh download").waitFor();
  const initial = saved.synced;
  const current = await owner
    .from("reservations")
    .select("id,name")
    .eq("trip_id", id)
    .single();
  assert.ifError(current.error);
  const rename = async (name) =>
    assert.ifError(
      (
        await owner
          .from("reservations")
          .update({ name })
          .eq("id", current.data.id)
      ).error,
    );
  await rename("Updated stay");
  await btn("Refresh download").tap();
  await reader.getByText("Download refreshed.").waitFor();
  assert.notEqual((await stored(reader))[0].synced, initial);
  await reader.locator("#plan").getByText("Updated stay").waitFor();
  await rename(current.data.name);
  reader.once("dialog", (d) => d.accept());
  await btn("Remove download").tap();
  await reader.getByText("Download removed.").waitFor();
  assert.equal((await stored(reader)).length, 0);
  await btn("Download for offline use").tap();
  await reader.getByText("Saved for offline use.", { exact: true }).waitFor();
  await reader.clock.setFixedTime(new Date(Date.now() + 8 * 86400000));
  assert.equal((await stored(reader)).length, 0);
  await reader.clock.setFixedTime(new Date());
  await reader.close();
}

export async function saveAndCheckRemoval(page, origin, id) {
  const reader = await page.context().newPage();
  await reader.goto(origin + "/offline.html#" + id);
  await reader
    .getByRole("button", { name: "Download for offline use" })
    .click();
  await reader.getByText("Saved for offline use.").waitFor({ timeout: 8000 });
  assert.equal((await stored(reader)).length, 1);
  return async () => {
    await reader.locator("#saved").waitFor({ state: "hidden", timeout: 6000 });
    assert.equal((await stored(reader)).length, 0);
    await reader.close();
  };
}

export async function touchMove(page, handle, target) {
  const cdp = await page.context().newCDPSession(page);
  await handle.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const from = await handle.boundingBox(),
    to = await target.boundingBox();
  const touch = (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  await touch("touchStart", from.x + 20, from.y + 20);
  await touch("touchMove", from.x + 25, from.y + 34);
  await touch("touchMove", to.x + 32, to.y + 10);
  await touch("touchEnd");
  await cdp.detach();
}
