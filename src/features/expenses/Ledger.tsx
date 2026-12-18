"use client";
import { useState } from "react";
import type { Tables } from "@/server/supabase/database.types";
import { TripForm } from "@/components/TripForm";
import { EntryEditor } from "./EntryEditor";
import {
  categories,
  converted,
  decimal,
  split,
  summarize,
  weightsOf,
} from "./math";

export type Entry = Tables<"expenses"> & { receipts: { id: string } | null };
export type Person = {
  id: string;
  name: string;
  self: boolean;
  included: boolean;
};
type Props = {
  path: string;
  people: Person[];
  rows: Entry[];
  base: string;
  today: string;
  revision: number;
  edit: boolean;
  owner: boolean;
  estimates: Record<string, number>;
  budget: number | null;
};
const panel = "min-w-0 space-y-4 rounded-3xl border p-4 sm:p-6";
function Bar({ value, max }: { value: bigint; max: bigint }) {
  return (
    <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
      <div
        className="h-full rounded-full bg-primary"
        style={{
          width: (max ? Number((value * 10000n) / max) / 100 : 0) + "%",
        }}
      />
    </div>
  );
}

export function Ledger({
  path,
  people,
  rows,
  base,
  today,
  edit,
  owner,
  revision,
  estimates,
  budget,
}: Props) {
  const [person, who] = useState(""),
    [category, which] = useState(""),
    [from, since] = useState(""),
    [to, until] = useState("");
  const [tab, select] = useState("Expenses");
  const { net, spent, paid, total, byCategory, days, payments } =
    summarize(rows);
  const money = (value: bigint | number) => base + " " + decimal(value, base);
  const name = (id: string) =>
    people.find((p) => p.id === id)?.name ?? "Unknown traveler";
  const props = { path, people, base, today };
  const visible = rows.filter(
    (e) =>
      (!person || person === e.payer || person in weightsOf(e.weights)) &&
      (!category || category === e.category) &&
      (!from || from <= e.spent_on) &&
      (!to || to >= e.spent_on),
  );
  const remaining = budget === null ? null : BigInt(budget) - total;
  const planned = Object.values(estimates).reduce((s, n) => s + BigInt(n), 0n);
  return (
    <div className="space-y-5 wrap-anywhere tabular-nums">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight">Expenses</h1>
        {edit && <EntryEditor {...props} />}
      </header>
      <div className="grid grid-cols-2 gap-4 rounded-3xl bg-muted p-5 sm:grid-cols-3">
        <div className="col-span-2 sm:col-auto">
          <p className="trip-label">Remaining budget</p>
          <strong
            className={
              "text-2xl " +
              (remaining !== null && remaining < 0n
                ? "text-destructive"
                : "text-primary")
            }
          >
            {remaining === null ? "No budget" : money(remaining)}
          </strong>
        </div>
        <div>
          <p className="trip-label">Spent</p>
          <strong className="text-xl">{money(total)}</strong>
        </div>
        <div>
          <p className="trip-label">Trip budget</p>
          <strong className="text-xl">
            {budget === null ? "Not set" : money(budget)}
          </strong>
        </div>
      </div>
      <nav
        aria-label="Expense views"
        className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
      >
        {["Expenses", "Budget", "Balances", "Analytics"].map((t) => (
          <button
            className={"trip-button " + (t === tab ? "primary" : "")}
            key={t}
            aria-pressed={t === tab}
            onClick={() => select(t)}
          >
            {t}
          </button>
        ))}
      </nav>
      {edit && (tab === "Expenses" || tab === "Balances") && (
        <details className="rounded-2xl border p-4">
          <summary className="cursor-pointer font-bold">
            Travelers ({people.length})
          </summary>
          <p className="my-3 text-sm">
            {people.map((p) => p.name).join(" · ")}
          </p>
          <TripForm
            path={path}
            fields={{ action: "traveler" }}
            label="Add traveler"
            className="trip-editor flex flex-wrap items-end gap-3"
            key={people.length}
          >
            <label>
              Traveler name
              <input required maxLength={60} name="name" />
            </label>
          </TripForm>
          <p className="mt-2 text-sm text-muted-foreground">
            Adding a name gives no account access.
          </p>
        </details>
      )}
      {tab === "Budget" && (
        <div className={panel}>
          <h2 className="text-xl font-bold">Budget plan · {base}</h2>
          <p>
            Category estimates total {money(planned)}.{" "}
            {budget !== null &&
              "Unallocated " + money(BigInt(budget) - planned) + "."}
          </p>
          {owner && (
            <TripForm
              key={revision}
              path={path}
              primary
              fields={{ action: "budget", revision, base }}
              label="Save budget"
              className="trip-editor space-y-4"
            >
              <label>
                Total trip budget
                <input
                  name="budget"
                  inputMode="decimal"
                  defaultValue={budget === null ? "" : decimal(budget, base)}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                {categories.map((c) => (
                  <label key={c}>
                    {c} estimate
                    <input
                      name={c}
                      inputMode="decimal"
                      defaultValue={
                        estimates[c] === undefined
                          ? ""
                          : decimal(estimates[c], base)
                      }
                    />
                  </label>
                ))}
              </div>
            </TripForm>
          )}
        </div>
      )}
      {(tab === "Budget" || tab === "Analytics") && (
        <section className={panel}>
          <h2 className="text-xl font-bold">Spending by category</h2>
          {categories.map((c) => {
            const actual = byCategory.get(c) ?? 0n,
              estimate = estimates[c];
            return (
              <div key={c}>
                <div className="flex flex-wrap justify-between gap-1">
                  <strong>{c}</strong>
                  <span>
                    {money(actual)} ·{" "}
                    {total
                      ? String((actual * 1000n) / total / 10n) +
                        "." +
                        String(((actual * 1000n) / total) % 10n)
                      : "0"}
                    %
                  </span>
                </div>
                <Bar value={actual} max={total} />
                <p className="mt-1 text-sm text-muted-foreground">
                  {estimate === undefined
                    ? "No estimate"
                    : "Estimated " +
                      money(estimate) +
                      " · Remaining " +
                      money(BigInt(estimate) - actual)}
                </p>
              </div>
            );
          })}
        </section>
      )}
      {tab === "Analytics" && (
        <section className={panel}>
          <h2 className="text-xl font-bold">Daily and cumulative spending</h2>
          {!days.length && <p>No spending yet.</p>}
          {days.map((d) => (
            <div key={d.day}>
              <strong>{d.day}</strong>
              <p className="text-sm">
                {money(d.value)} daily · {money(d.running)} cumulative
              </p>
              <Bar value={d.running} max={total} />
            </div>
          ))}
        </section>
      )}
      {(tab === "Balances" || tab === "Analytics") && (
        <section className={panel}>
          <h2 className="text-xl font-bold">Traveler spending</h2>
          {people.map((p) => {
            const n = net.get(p.id) ?? 0n;
            return (
              <div key={p.id} className="border-b pb-3 last:border-0">
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>{p.name}</strong>
                  <span className="font-bold text-primary">
                    {n === 0n
                      ? "Settled"
                      : n > 0n
                        ? "Gets back " + money(n)
                        : "Owes " + money(-n)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Paid {money(paid.get(p.id) ?? 0n)} · Share{" "}
                  {money(spent.get(p.id) ?? 0n)}
                </p>
                <Bar value={spent.get(p.id) ?? 0n} max={total} />
              </div>
            );
          })}
        </section>
      )}
      {tab === "Balances" && (
        <section className={panel}>
          <h2 className="text-xl font-bold">Suggested settlements</h2>
          {payments.length ? (
            payments.map((p) => (
              <p key={p.from + p.to}>
                {name(p.from)} → {name(p.to)} ·{" "}
                <strong>{money(p.value)}</strong>
              </p>
            ))
          ) : (
            <p>All balances are settled.</p>
          )}
          {edit && people.length > 1 && <EntryEditor {...props} settle />}
          <p className="text-sm text-muted-foreground">
            Completed payments appear in Expenses and adjust balances only.
          </p>
        </section>
      )}
      {tab === "Expenses" && (
        <>
          <details className="trip-editor rounded-2xl border p-4">
            <summary className="cursor-pointer font-bold">
              Filter entries · {visible.length} of {rows.length}
            </summary>
            <div className="my-4 grid gap-3 sm:grid-cols-2">
              <label>
                Traveler
                <select value={person} onChange={(e) => who(e.target.value)}>
                  <option value="">All travelers</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Filter category
                <select
                  value={category}
                  onChange={(e) => which(e.target.value)}
                >
                  <option value="">All categories</option>
                  {[...categories, "Settlement"].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                From
                <input
                  type="date"
                  value={from}
                  onChange={(e) => since(e.target.value)}
                />
              </label>
              <label>
                Through
                <input
                  type="date"
                  value={to}
                  onChange={(e) => until(e.target.value)}
                />
              </label>
            </div>
            <button
              className="trip-button"
              onClick={() => {
                who("");
                which("");
                since("");
                until("");
              }}
            >
              Clear filters
            </button>
          </details>
          {!visible.length && (
            <p className="py-8 text-center">
              {rows.length
                ? "No matching entries."
                : "No expenses recorded yet."}
            </p>
          )}
          {visible.map((e) => {
            const weights = weightsOf(e.weights),
              settled = e.method === "Settlement";
            const original = split(BigInt(e.amount_minor), weights);
            const value = converted(e.amount_minor, e.currency, base, e.rate);
            const fields = { base, id: e.id, revision: e.revision };
            return (
              <details className={panel} key={e.id}>
                <summary className="cursor-pointer">
                  <span className="text-sm text-muted-foreground">
                    {e.spent_on} · {e.category}
                  </span>
                  <span className="mt-2 flex flex-wrap justify-between gap-2 font-extrabold">
                    <span>
                      {settled
                        ? name(e.payer) + " → " + name(Object.keys(weights)[0]!)
                        : e.description}
                    </span>
                    <span>{money(value)}</span>
                  </span>
                  {!settled && (
                    <span className="text-sm">
                      Paid by {name(e.payer)} · {e.method}
                    </span>
                  )}
                </summary>
                {e.currency !== base && (
                  <p>
                    {e.currency} {decimal(e.amount_minor, e.currency)} · 1{" "}
                    {e.currency} = {e.rate} {base}
                  </p>
                )}
                {!settled && (
                  <ul className="divide-y text-sm">
                    {Object.entries(split(value, weights)).map(([id, n]) => (
                      <li
                        key={id}
                        className="flex flex-wrap justify-between gap-2 py-2"
                      >
                        <span>
                          {name(id)}{" "}
                          {e.method === "Percent" &&
                            decimal(weights[id]!, "USD") + "%"}
                        </span>
                        <span>
                          {e.currency !== base &&
                            e.currency +
                              " " +
                              decimal(original[id]!, e.currency) +
                              " · "}
                          {money(n)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {e.receipts ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      download
                      href={
                        path.replace(/ledger$/, "receipts/") + e.receipts.id
                      }
                    >
                      Download receipt
                    </a>
                    {edit && (
                      <TripForm
                        path={path}
                        fields={{
                          ...fields,
                          action: "remove",
                          receipt: e.receipts.id,
                        }}
                        label="Remove receipt"
                        confirm="Delete this receipt for everyone?"
                      />
                    )}
                  </div>
                ) : (
                  edit &&
                  !settled && (
                    <TripForm
                      path={path}
                      fields={{ ...fields, action: "attach" }}
                      label="Attach receipt"
                      className="space-y-2 text-sm"
                    >
                      <label>
                        PDF or image up to 2 MB · visible to all trip members
                        <input
                          className="my-3 block w-full"
                          required
                          type="file"
                          name="file"
                          accept="application/pdf,image/png,image/jpeg,image/webp"
                        />
                      </label>
                    </TripForm>
                  )
                )}
                {edit && (
                  <div className="flex flex-wrap gap-2">
                    {!settled && (
                      <EntryEditor {...props} entry={e} key={e.revision} />
                    )}
                    <TripForm
                      path={path}
                      fields={{ ...fields, action: "delete" }}
                      label={settled ? "Undo settlement" : "Delete expense"}
                      disabled={!!e.receipts}
                      confirm="Remove this entry and recalculate all balances?"
                    />
                  </div>
                )}
              </details>
            );
          })}
        </>
      )}
    </div>
  );
}
