import assert from "node:assert/strict";
import { test } from "node:test";
import {
  converted,
  decimal,
  split,
  summarize,
} from "../src/features/expenses/math.ts";

test("manual decimal conversion rounds once, half up, across currency precisions", () => {
  assert.equal(converted(101, "USD", "JPY", "150"), 152n);
  assert.equal(converted(1, "JPY", "KWD", "0.0035"), 4n);
  assert.equal(converted(1005, "KWD", "USD", "1"), 101n);
  assert.equal(
    converted(999999999999999, "JPY", "USD", "1000000"),
    99999999999999900000000n,
  );
  assert.equal(decimal(-1n, "KWD"), "-0.001");
  assert.throws(() => converted(1, "USD", "USD", "2"));
  assert.throws(() => converted(1, "EUR", "USD", "0"));
});
test("largest remainders preserve every unit with stable ties", () => {
  assert.deepEqual(split(10n, { c: 1, a: 1, b: 1 }), { a: 4n, b: 3n, c: 3n });
  assert.deepEqual(split(101n, { a: 2500, b: 7500 }), { a: 25n, b: 76n });
  assert.deepEqual(split(101n, { a: 100, b: 1 }), { a: 100n, b: 1n });
  for (let i = 1n; i < 1000n; i++) {
    const parts = split(i, { a: 3333, b: 3333, c: 3334 });
    assert.equal(
      Object.values(parts).reduce((a, b) => a + b),
      i,
    );
  }
});
test("suggested transfers zero balances without inflating daily or category spend", () => {
  const item = {
    spent_on: "2026-12-02",
    payer: "a",
    method: "Equal",
    category: "Food",
    amount_minor: 100,
    currency: "USD",
    base_currency: "USD",
    rate: "1",
    weights: { a: 1, b: 1, c: 1 },
  };
  const entries = [
    item,
    {
      ...item,
      payer: "b",
      spent_on: "2026-12-01",
      method: "Percent",
      weights: { a: 2500, c: 7500 },
    },
  ];
  const result = summarize(entries);
  assert.deepEqual(result.payments, summarize([...entries].reverse()).payments);
  const payments = result.payments.map((p) => ({
    ...item,
    method: "Settlement",
    payer: p.from,
    weights: { [p.to]: 1 },
    amount_minor: Number(p.value),
  }));
  const after = summarize([...entries, ...payments]);
  assert.equal(after.total, 200n);
  assert.equal(after.byCategory.get("Food"), 200n);
  assert.equal(after.spent.get("c"), 108n);
  assert.deepEqual(
    after.days.map((d) => d.running),
    [100n, 200n],
  );
  assert.equal(after.payments.length, 0);
  assert.ok([...after.net.values()].every((n) => n === 0n));
});

export async function exerciseExpenses(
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
  const save = async (name) => {
    const done = page.waitForResponse(
      (r) => r.url() === url + "/ledger" && r.request().method() === "POST",
    );
    await button(name).click();
    const response = await done;
    assert.equal(response.status(), 200, await response.text());
  };
  await page.goto(url + "/expenses");
  await button("Budget").click();
  await field("budget").fill("30000");
  await field("Food").fill("5000");
  await save("Save budget");
  await page.getByText(/Unallocated JPY 25000/).waitFor();
  await button("Expenses").click();
  await page.getByText(/Travelers \(/).click();
  await field("name").fill("Guest");
  await save("Add traveler");
  await page.getByText(/Guest/).first().waitFor();
  const people = (await owner.from("travelers").select().eq("trip_id", trip_id))
    .data;
  const ownerId = (await owner.auth.getUser()).data.user.id;
  const actor = people.find((p) => p.member === ownerId);
  const guest = people.find((p) => p.name === "Guest");
  await button("Add expense").click();
  await field("description").fill("Lunch");
  await field("amount").fill("10.01");
  await field("currency").selectOption("USD");
  await field("rate").fill("150");
  await field("category").selectOption("Food");
  await page.getByRole("combobox", { name: "Split" }).selectOption("Percent");
  await field(actor.id).fill("40");
  await field(guest.id).fill("60");
  await save("Save expense");
  await page.getByText("Lunch", { exact: true }).click();
  await page.getByText("JPY 28498").waitFor();
  await fits();
  await field("file").setInputFiles({
    name: "meal.png",
    mimeType: "image/png",
    buffer: png,
  });
  await save("Attach receipt");
  const link = page.getByRole("link", { name: "Download receipt" });
  const doc = origin + (await link.getAttribute("href"));
  assert.equal((await page.request.get(doc)).status(), 200);
  assert.equal((await globalThis.fetch(doc)).status, 404);
  const record = (
    await owner.from("expenses").select().eq("trip_id", trip_id).single()
  ).data;
  assert.equal(record.rate, "150");
  assert.deepEqual(
    (await other.from("expenses").select().eq("trip_id", trip_id)).data,
    [],
  );
  const membership = {
    trip_id,
    user_id: (await other.auth.getUser()).data.user.id,
  };
  assert.ifError(
    (await owner.from("trip_members").insert({ ...membership, role: "viewer" }))
      .error,
  );
  const storage = other.storage.from("triply-documents");
  const key = "receipts/" + doc.split("/").pop();
  assert.ok((await storage.download(key)).data);
  assert.deepEqual(
    (await other.from("expenses").delete().eq("id", record.id).select()).data,
    [],
  );
  assert.ifError(
    (await owner.from("trip_members").delete().match(membership)).error,
  );
  assert.ok((await storage.download(key)).error);
  page.once("dialog", (d) => d.accept());
  await save("Remove receipt");
  await link.waitFor({ state: "detached" });
  await button("Edit expense").click();
  await field("amount").fill("10");
  await save("Save expense");
  await page.getByText("JPY 28500").waitFor();
  await button("Edit expense").click();
  await page.getByRole("combobox", { name: "Split" }).selectOption("Amounts");
  await field(actor.id).fill("4");
  await field(guest.id).fill("6");
  await save("Save expense");
  await page.getByText(/Paid by .*Amounts/).waitFor();
  await page.getByText(/Filter entries/).click();
  await page
    .getByRole("combobox", { name: "Filter category" })
    .selectOption("Flights");
  await page.getByText("No matching entries.").waitFor();
  await button("Clear filters").click();
  await page.getByText("Lunch", { exact: true }).waitFor();
  await button("Analytics").click();
  await page.getByText(/JPY 1500 cumulative/).waitFor();
  await button("Balances").click();
  await button("Record settlement").click();
  await field("payer").selectOption(guest.id);
  await field("recipient").selectOption(actor.id);
  await field("amount").fill("900");
  await save("Confirm completed payment");
  await page.getByText("All balances are settled.").waitFor();
  await button("Expenses").click();
  await page.getByText("Lunch", { exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await save("Delete expense");
  await page.getByText("Lunch", { exact: true }).waitFor({ state: "detached" });
}
