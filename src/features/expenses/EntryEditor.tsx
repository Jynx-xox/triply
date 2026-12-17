"use client";
import { useState, useRef } from "react";
import { TripForm } from "@/components/TripForm";
import { categories, decimal, weightsOf } from "./math";
import type { Entry, Person } from "./Ledger";

export function EntryEditor({
  path,
  people,
  base,
  today,
  entry,
  settle = false,
}: {
  path: string;
  people: Person[];
  base: string;
  today: string;
  entry?: Entry;
  settle?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [currency, setCurrency] = useState(entry?.currency ?? base);
  const [method, setMethod] = useState(entry?.method ?? "Equal");
  const weights = weightsOf(entry?.weights ?? {});
  const options = people.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));
  const title = settle
    ? "Record settlement"
    : entry
      ? "Edit expense"
      : "Add expense";
  return (
    <>
      <button
        className={"trip-button " + (!entry && !settle ? "primary" : "")}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        {title}
      </button>
      <dialog
        ref={dialog}
        aria-label={title}
        className="m-auto max-h-[92dvh] w-[min(96%,36rem)] rounded-3xl bg-background text-foreground backdrop:bg-black/50"
        onClose={() => {
          setOpen(false);
          setCurrency(entry?.currency ?? base);
          setMethod(entry?.method ?? "Equal");
        }}
      >
        {open && (
          <TripForm
            path={path}
            fields={{
              base,
              action: entry ? "edit" : "create",
              revision: entry?.revision ?? 0,
              id: entry?.id ?? "",
              method: settle ? "Settlement" : method,
            }}
            label={settle ? "Confirm completed payment" : "Save expense"}
            primary
            onSaved={() => dialog.current?.close()}
            className="trip-editor space-y-4 p-5"
          >
            <header className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold">{title}</h2>
              <button
                type="button"
                className="trip-button"
                onClick={() => dialog.current?.close()}
              >
                Cancel
              </button>
            </header>
            {settle ? (
              <p>
                Record money already paid in {base}. Triply does not transfer
                funds.
              </p>
            ) : (
              <label>
                Description
                <input
                  name="description"
                  maxLength={200}
                  defaultValue={entry?.description}
                  required
                />
              </label>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                Amount
                <input
                  name="amount"
                  inputMode="decimal"
                  required
                  defaultValue={
                    entry ? decimal(entry.amount_minor, entry.currency) : ""
                  }
                />
              </label>
              {!settle && (
                <label>
                  Currency
                  <select
                    name="currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                  >
                    {Intl.supportedValuesOf("currency").map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              )}
              {currency !== base && (
                <label key={currency}>
                  1 {currency} in {base}
                  <input
                    inputMode="decimal"
                    name="rate"
                    required
                    defaultValue={
                      entry?.currency === currency ? entry.rate : ""
                    }
                  />
                </label>
              )}
              <label>
                Date
                <input
                  name="date"
                  type="date"
                  required
                  defaultValue={entry?.spent_on ?? today}
                />
              </label>
              {!settle && (
                <label>
                  Category
                  <select name="category" defaultValue={entry?.category}>
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Paid by
                <select
                  name="payer"
                  defaultValue={entry?.payer ?? people.find((p) => p.self)?.id}
                >
                  {options}
                </select>
              </label>
              {settle ? (
                <label>
                  Paid to
                  <select name="recipient" required defaultValue="">
                    <option value="">Choose recipient</option>
                    {options}
                  </select>
                </label>
              ) : (
                <label>
                  Split
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value)}
                  >
                    <option>Equal</option>
                    <option>Amounts</option>
                    <option value="Percent">Percentages</option>
                  </select>
                </label>
              )}
            </div>
            {!settle && (
              <fieldset
                key={method}
                className="space-y-2 rounded-2xl bg-muted p-4"
              >
                <legend>
                  {method === "Equal"
                    ? "Include travelers"
                    : method === "Percent"
                      ? "Shares totaling 100%"
                      : "Shares in " + currency}
                </legend>
                {people.map((p) => {
                  const w = weights[p.id];
                  return (
                    <label
                      key={p.id}
                      className="flex min-h-11 items-center justify-between gap-3"
                    >
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        {p.name}
                      </span>
                      {method === "Equal" ? (
                        <input
                          type="checkbox"
                          className="size-5"
                          name={p.id}
                          defaultChecked={entry ? !!w : p.included}
                        />
                      ) : (
                        <span className="w-28">
                          <input
                            name={p.id}
                            inputMode="decimal"
                            placeholder="0"
                            defaultValue={
                              entry?.method === method && w
                                ? decimal(
                                    w,
                                    method === "Percent"
                                      ? "USD"
                                      : entry.currency,
                                  )
                                : ""
                            }
                          />
                        </span>
                      )}
                    </label>
                  );
                })}
              </fieldset>
            )}
          </TripForm>
        )}
      </dialog>
    </>
  );
}
