"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { ActivityFields, DayInput } from "./ActivityFields";
import type { Activity, Schedule } from "./model";

export type Edit =
  | { kind: "create"; day: string }
  | { kind: "edit" | "move" | "delete"; item: Activity };
export function Editor({
  edit,
  trip,
  all,
  close,
  save,
  error,
  pending,
}: {
  edit: Edit;
  trip: Schedule;
  all: Map<string, Activity[]>;
  close: () => void;
  save: (form: FormData) => void;
  error: string;
  pending: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const item = edit.kind === "create" ? undefined : edit.item;
  const [day, change] = useState(
    edit.kind === "create" ? edit.day : (edit.item.day ?? ""),
  );
  const options = (all.get(day) ?? []).filter((row) => row.id !== item?.id);
  const title = {
    create: "Add activity",
    edit: "Edit activity",
    move: "Move activity",
    delete: "Delete activity",
  }[edit.kind];
  useEffect(() => {
    const modal = ref.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="editor-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) close();
      }}
      className="m-auto max-h-[92dvh] w-[min(95%,35rem)] rounded-3xl bg-background text-foreground backdrop:bg-black/45"
    >
      <form
        method="post"
        className="trip-editor"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          data.set("operation", edit.kind);
          if (item) data.set("id", item.id);
          save(data);
        }}
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-background px-5 py-2">
          <h2 id="editor-title" className="text-xl font-extrabold">
            {title}
          </h2>
          <button
            type="button"
            className="grid size-11 place-items-center"
            aria-label="Close"
            disabled={pending}
            onClick={close}
          >
            <X size={20} />
          </button>
        </header>
        <div className="space-y-4 p-5">
          {edit.kind === "delete" ? (
            <p className="wrap-anywhere">
              Permanently delete “{edit.item.title}” from this trip for
              everyone?
            </p>
          ) : edit.kind === "move" ? (
            <>
              <p className="font-semibold wrap-anywhere">{edit.item.title}</p>
              <DayInput trip={trip} day={day} change={change} />
              <label className="block">
                Position
                <select
                  key={day}
                  name="position"
                  defaultValue={
                    day === (edit.item.day ?? "")
                      ? edit.item.position
                      : options.length + 1
                  }
                >
                  {options.map((a, i) => (
                    <option key={a.id} value={i + 1}>
                      {i + 1} · Before {a.title}
                    </option>
                  ))}
                  <option value={options.length + 1}>
                    {options.length + 1} · End of list
                  </option>
                </select>
              </label>
            </>
          ) : (
            <ActivityFields trip={trip} day={day} item={item} />
          )}
        </div>
        <footer className="sticky bottom-0 z-10 border-t bg-background p-4">
          {error && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={pending}
              className="trip-button"
              onClick={close}
            >
              Cancel
            </button>
            <button
              disabled={pending}
              className={
                edit.kind === "delete"
                  ? "trip-button bg-red-700 text-white hover:bg-red-800"
                  : "trip-button primary"
              }
            >
              {pending
                ? "Saving…"
                : edit.kind === "edit"
                  ? "Save changes"
                  : title}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
