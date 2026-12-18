"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Pencil, Copy, Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { useTripMutation } from "./useTripMutation";

export function TripActions({
  id,
  revision,
  archived,
  role,
}: {
  id: string;
  revision: number;
  archived: boolean;
  role: string;
}) {
  const { save, error, pending } = useTripMutation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<"archive" | "delete" | null>(null);
  function run(name: string) {
    const form = new FormData();
    form.set("action", name);
    form.set("id", id);
    form.set("revision", String(revision));
    void save(form);
  }
  function confirm(name: "archive" | "delete") {
    setAction(name);
    dialog.current?.showModal();
  }
  return (
    <>
      <div
        className={
          role === "owner"
            ? "grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
            : "flex"
        }
      >
        {role === "owner" && (
          <Link href={"/trips/" + id + "/edit"} className="trip-button primary">
            <Pencil size={16} />
            Edit trip
          </Link>
        )}
        <button
          className="trip-button"
          disabled={pending}
          onClick={() => run("duplicate")}
        >
          <Copy size={16} />
          Duplicate
        </button>
        {role === "owner" && (
          <>
            {archived ? (
              <button
                disabled={pending}
                className="trip-button"
                onClick={() => run("restore")}
              >
                <ArchiveRestore size={16} />
                Restore
              </button>
            ) : (
              <button
                disabled={pending}
                className="trip-button"
                onClick={() => confirm("archive")}
              >
                <Archive size={16} />
                Archive
              </button>
            )}
            <button
              disabled={pending}
              className="trip-button text-destructive"
              onClick={() => confirm("delete")}
            >
              <Trash2 size={16} />
              Delete
            </button>
          </>
        )}
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="confirm-trip"
        className="m-auto w-[min(92%,27rem)] rounded-3xl bg-background p-6 text-foreground backdrop:bg-black/45"
        onClose={() => setAction(null)}
      >
        <h2 id="confirm-trip" className="text-xl font-extrabold">
          {action === "delete" ? "Delete this trip?" : "Archive this trip?"}
        </h2>
        <p className="my-4 text-muted-foreground">
          {action === "delete"
            ? "This permanently deletes the trip, activities, trackers and reservations for everyone. Remove any reservation documents first. This cannot be undone."
            : "This moves the trip to Archived for all members. You can restore it later."}
        </p>
        {error && (
          <p role="alert" className="mb-4 text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <button
            disabled={pending}
            className="trip-button"
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          <button
            disabled={pending}
            className="trip-button bg-red-700 text-white hover:bg-red-800"
            onClick={() => action && run(action)}
          >
            {action === "delete" ? "Delete trip" : "Archive trip"}
          </button>
        </div>
      </dialog>
      {error && !action && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
