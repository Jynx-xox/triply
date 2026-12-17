"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, RefreshCw } from "lucide-react";
import { amount } from "@/features/trips/model";
import { type Criteria, cabins, stops } from "./model";

type Watch = {
  id: string;
  revision: number;
  paused: boolean;
  criteria: Criteria;
  target: number;
  following: boolean;
  unread: boolean;
};
export function TrackerControls({
  tripId,
  currency,
  watch,
  canEdit,
  active,
  currencies,
}: {
  tripId: string;
  currency: string;
  watch?: Watch;
  canEdit: boolean;
  active: boolean;
  currencies: string[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const c = watch?.criteria;
  function open(remove = false) {
    setMessage("");
    setError("");
    setDeleting(remove);
    dialog.current?.showModal();
  }
  function send(action: string, form = new FormData()) {
    if (pending) return;
    form.set("action", action);
    if (watch) {
      form.set("watch", watch.id);
      form.set("revision", String(watch.revision));
    }
    setError("");
    setMessage("");
    start(async () => {
      try {
        const res = await fetch("/trips/" + tripId + "/flight-tracker", {
          method: "POST",
          body: form,
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error);
          return;
        }
        dialog.current?.close();
        setMessage(json.message);
        router.refresh();
      } catch {
        setError(
          "Unable to confirm this change. Check your connection and reload.",
        );
      }
    });
  }
  const title = deleting
    ? "Delete tracker"
    : watch
      ? "Edit tracker"
      : "Track a flight";
  return (
    <div className="space-y-3">
      {!watch ? (
        <button className="trip-button primary" onClick={() => open()}>
          <Plus size={16} />
          Track a flight
        </button>
      ) : (
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <>
              <button
                className="trip-button primary"
                disabled={pending || !active || watch.paused}
                onClick={() => send("refresh")}
              >
                <RefreshCw size={15} />
                Refresh
              </button>
              <button
                className="trip-button"
                disabled={pending}
                onClick={() => send(watch.paused ? "resume" : "pause")}
              >
                {watch.paused ? "Resume" : "Pause"}
              </button>
              <button
                className="trip-button"
                disabled={pending}
                onClick={() => open()}
              >
                Edit
              </button>
            </>
          )}
          <button
            className="trip-button"
            disabled={pending}
            onClick={() => send(watch.following ? "mute" : "follow")}
          >
            {watch.following ? "Mute alerts" : "Enable alerts"}
          </button>
          {watch.unread && (
            <button
              className="trip-button"
              disabled={pending}
              onClick={() => send("read")}
            >
              Mark read
            </button>
          )}
          {canEdit && (
            <button
              className="trip-button text-destructive"
              disabled={pending}
              onClick={() => open(true)}
            >
              Delete
            </button>
          )}
        </div>
      )}
      {pending && <p role="status">Working…</p>}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {canEdit && (
        <dialog
          ref={dialog}
          aria-label={title}
          className="m-auto max-h-[92dvh] w-[min(95%,36rem)] rounded-3xl bg-background text-foreground backdrop:bg-black/50"
        >
          <form
            className="trip-editor space-y-5 p-6"
            method="dialog"
            onSubmit={(e) => {
              e.preventDefault();
              send(
                deleting ? "delete" : watch ? "edit" : "create",
                new FormData(e.currentTarget),
              );
            }}
          >
            <h2 className="text-2xl font-extrabold">{title}</h2>
            {deleting ? (
              <p>
                Delete {c?.departure_id} to {c?.arrival_id} and all its price
                history for everyone? This cannot be undone.
              </p>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label>
                    Origin airport
                    <input
                      required
                      name="departure_id"
                      placeholder="IATA code"
                      minLength={3}
                      maxLength={3}
                      className="uppercase"
                      defaultValue={c?.departure_id}
                    />
                  </label>
                  <label>
                    Destination airport
                    <input
                      required
                      name="arrival_id"
                      placeholder="IATA code"
                      minLength={3}
                      maxLength={3}
                      className="uppercase"
                      defaultValue={c?.arrival_id}
                    />
                  </label>
                  <label>
                    Departure
                    <input
                      required
                      type="date"
                      name="outbound_date"
                      defaultValue={c?.outbound_date}
                    />
                  </label>
                  <label>
                    Return (optional)
                    <input
                      type="date"
                      name="return_date"
                      defaultValue={c?.return_date}
                    />
                  </label>
                  <label>
                    Travelers (adults)
                    <input
                      required
                      type="number"
                      name="adults"
                      min={1}
                      max={9}
                      defaultValue={c?.adults ?? 1}
                    />
                  </label>
                  <label>
                    Cabin
                    <select name="travel_class" defaultValue={c?.travel_class}>
                      {cabins.map((v, i) => (
                        <option key={v} value={i + 1}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Airlines (optional)
                    <input
                      name="include_airlines"
                      maxLength={40}
                      placeholder="IATA codes, comma separated"
                      defaultValue={c?.include_airlines}
                    />
                  </label>
                  <label>
                    Stops
                    <select name="stops" defaultValue={c?.stops}>
                      {stops.map((v, i) => (
                        <option key={v} value={i}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Currency
                    <select
                      name="currency"
                      defaultValue={c?.currency ?? currency}
                    >
                      {currencies.map((code) => (
                        <option key={code}>{code}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Target price
                    <input
                      name="target"
                      inputMode="decimal"
                      required
                      defaultValue={
                        watch
                          ? amount(watch.target, watch.criteria.currency)
                          : ""
                      }
                    />
                  </label>
                </div>
                {watch ? (
                  <p className="text-sm">
                    Changing search criteria starts a new history. Changing only
                    the target keeps your observations.
                  </p>
                ) : (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="alerts" defaultChecked />{" "}
                    Notify me of price drops
                  </label>
                )}
              </>
            )}
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="trip-button"
                disabled={pending}
                onClick={() => {
                  dialog.current?.close();
                  setError("");
                }}
              >
                Cancel
              </button>
              <button
                disabled={pending}
                className={
                  deleting
                    ? "trip-button bg-red-700 text-white hover:bg-red-800"
                    : "trip-button primary"
                }
              >
                {deleting ? title : watch ? "Save changes" : "Save tracker"}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
}
