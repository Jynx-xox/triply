"use client";
import { useRef, useState } from "react";
import { TripForm } from "@/components/TripForm";
import { amount } from "@/features/trips/model";
import { kinds, type Booking } from "./model";
import type { Activity } from "@/features/itinerary/model";

type Option = Pick<
  Activity,
  | "id"
  | "title"
  | "day"
  | "start_time"
  | "address"
  | "cost_minor"
  | "currency"
  | "website"
>;
export function BookingEditor({
  path,
  zone,
  currency,
  activities,
  booking: b,
}: {
  path: string;
  zone: string;
  currency: string;
  activities: Option[];
  booking?: Booking;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const title = b ? "Edit reservation" : "Add reservation";
  function close() {
    ref.current?.close();
  }
  return (
    <>
      <button
        className={"trip-button " + (!b ? "primary" : "")}
        onClick={() => {
          setOpen(true);
          ref.current?.showModal();
        }}
      >
        {title}
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        aria-label={title}
        className="m-auto max-h-[92dvh] w-[min(96%,40rem)] rounded-3xl bg-background text-foreground backdrop:bg-black/50"
      >
        {open && (
          <TripForm
            path={path}
            fields={
              b
                ? { action: "edit", id: b.id, revision: b.revision }
                : { action: "create" }
            }
            label="Save reservation"
            primary
            onSaved={close}
            className="trip-editor space-y-5 p-5 sm:p-7"
          >
            <header className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold">{title}</h2>
              <button type="button" className="trip-button" onClick={close}>
                Cancel
              </button>
            </header>
            {!!activities.length && (
              <div className="rounded-2xl bg-muted p-4">
                <label className="block">
                  Link itinerary activity
                  <select name="activity" defaultValue={b?.activity_id ?? ""}>
                    <option value="">No linked activity</option>
                    {activities.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.day ?? "Unscheduled"} · {a.title}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="mt-2 min-h-10 text-sm font-bold text-primary"
                  onClick={(e) => {
                    const form = e.currentTarget.form;
                    if (!form) return;
                    const activity = activities.find(
                      (a) => a.id === new FormData(form).get("activity"),
                    );
                    if (!activity) return;
                    const fill = (field: string, value: string | null) => {
                      const el = form.elements.namedItem(field);
                      if (
                        value &&
                        (el instanceof HTMLInputElement ||
                          el instanceof HTMLSelectElement) &&
                        (!el.value || field === "currency")
                      )
                        el.value = value;
                    };
                    fill("name", activity.title);
                    if (activity.day && activity.start_time)
                      fill(
                        "start",
                        activity.day + "T" + activity.start_time.slice(0, 5),
                      );
                    fill("address", activity.address);
                    if (activity.website?.startsWith("https://"))
                      fill("website", activity.website);
                    if (
                      activity.cost_minor !== null &&
                      !new FormData(form).get("cost")
                    ) {
                      fill(
                        "cost",
                        amount(activity.cost_minor, activity.currency),
                      );
                      fill("currency", activity.currency);
                    }
                  }}
                >
                  Fill empty fields from activity
                </button>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                Type
                <select name="kind" defaultValue={b?.kind}>
                  {kinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label>
                Confirmation number
                <input
                  name="confirmation"
                  maxLength={150}
                  defaultValue={b?.confirmation ?? ""}
                />
              </label>
              <label className="sm:col-span-2">
                Reservation name
                <input
                  name="name"
                  required
                  maxLength={150}
                  defaultValue={b?.name}
                />
              </label>
              <p className="text-sm text-muted-foreground sm:col-span-2">
                Enter dates and times in {zone.replaceAll("_", " ")}.
              </p>
              <label>
                Start
                <input
                  type="datetime-local"
                  name="start"
                  required
                  defaultValue={b?.starts_local.slice(0, 16)}
                />
              </label>
              <label>
                End (optional)
                <input
                  type="datetime-local"
                  name="end"
                  defaultValue={b?.ends_local?.slice(0, 16)}
                />
              </label>
              <label className="sm:col-span-2">
                Address
                <input
                  name="address"
                  maxLength={500}
                  defaultValue={b?.address ?? ""}
                />
              </label>
              <label>
                Total cost
                <input
                  name="cost"
                  inputMode="decimal"
                  defaultValue={b ? amount(b.cost_minor, b.currency) : ""}
                />
              </label>
              <label>
                Currency
                <select name="currency" defaultValue={b?.currency ?? currency}>
                  {Intl.supportedValuesOf("currency").map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2">
                Booking URL
                <input
                  type="url"
                  placeholder="https://"
                  name="website"
                  maxLength={2048}
                  defaultValue={b?.website ?? ""}
                />
              </label>
              <label className="sm:col-span-2">
                Notes
                <textarea
                  name="notes"
                  maxLength={4000}
                  defaultValue={b?.notes ?? ""}
                />
              </label>
            </div>
            <label>
              <input type="checkbox" name="shared" defaultChecked={b?.shared} />{" "}
              Share reservation and files with all trip members
            </label>
            <p className="text-sm text-muted-foreground">
              Otherwise only the creator and trip owner have access. Attach
              documents after saving.
            </p>
          </TripForm>
        )}
      </dialog>
    </>
  );
}
