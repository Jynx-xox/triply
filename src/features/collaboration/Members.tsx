"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { forget } from "@/features/offline/storage";
import { Copy, Link2 } from "lucide-react";
import type { Database } from "@/server/supabase/database.types";
import { displayTime } from "@/features/flights/model";

type Functions = Database["public"]["Functions"];
export function Members({
  tripId,
  people,
  invites,
}: {
  tripId: string;
  people: Functions["member_list"]["Returns"];
  invites: Functions["pending_invitations"]["Returns"];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [links, setLinks] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const owner = people.some((p) => p.is_self && p.member_role === "owner");
  function run(
    action: string,
    fields: Record<string, string>,
    prompt?: string,
  ) {
    if (pending || (prompt && !window.confirm(prompt))) return;
    setError("");
    setMessage("");
    start(async () => {
      try {
        const response = await fetch("/trips/" + tripId + "/membership", {
          method: "POST",
          body: new URLSearchParams({ ...fields, action }),
        });
        const result = await response.json();
        if (!response.ok) {
          setError(result.error);
          return;
        }
        if (action === "leave") {
          await forget(tripId).catch(() => {});
          location.replace("/trips");
          return;
        }
        if (action === "invite")
          setLinks((prev) => ({ ...prev, [result.id]: result.link }));
        if (action === "revoke")
          setLinks((prev) => {
            const next = { ...prev };
            delete next[fields.id!];
            return next;
          });
        router.refresh();
      } catch {
        setError("Unable to confirm the change. Reload before retrying.");
      }
    });
  }
  async function copy(link: string) {
    setError("");
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Link copied.");
    } catch {
      setError("Select the link and copy it manually.");
    }
  }
  return (
    <div className="space-y-6">
      {owner && (
        <section className="space-y-4 rounded-3xl bg-muted p-5 sm:p-6">
          <h2 className="text-xl font-extrabold">Invite a traveler</h2>
          <p className="text-sm">
            Viewers can read the shared plan. Editors can change activities,
            shared trackers and expenses, and manage their own reservations.
            Only the owner can change trip settings and members.
          </p>
          <form
            className="trip-editor flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              run("invite", {
                role: String(new FormData(e.currentTarget).get("role")),
              });
            }}
          >
            <label className="grow">
              Access
              <select name="role">
                <option value="viewer">Viewer</option>
                <option value="editor">Editor</option>
              </select>
            </label>
            <button className="trip-button primary" disabled={pending}>
              <Link2 size={16} />
              Create link
            </button>
          </form>
          <p className="text-sm text-muted-foreground">
            Anyone with the link can use it once within 48 hours. Send it
            privately. Copy it before leaving this page.
          </p>
          {invites.length > 0 && (
            <h3 className="font-bold">Active invitations</h3>
          )}
          {invites.map((i) => {
            const link = links[i.invite_id];
            return (
              <div
                key={i.invite_id}
                className="space-y-2 rounded-2xl bg-background p-4"
              >
                <p className="text-sm">
                  <strong className="capitalize">{i.access_role}</strong> ·
                  Expires {displayTime(i.expires_at)}
                </p>
                {link && (
                  <input
                    readOnly
                    aria-label="Invitation link"
                    value={link}
                    onFocus={(e) => e.target.select()}
                    className="w-full rounded-lg border px-2 py-3 text-sm"
                  />
                )}
                <div className="flex flex-wrap gap-2">
                  {link && (
                    <button className="trip-button" onClick={() => copy(link)}>
                      <Copy size={15} />
                      Copy link
                    </button>
                  )}
                  <button
                    className="trip-button text-destructive"
                    disabled={pending}
                    onClick={() =>
                      run(
                        "revoke",
                        { id: i.invite_id },
                        "Revoke this invitation link?",
                      )
                    }
                  >
                    Revoke
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}
      {message && <p role="status">{message}</p>}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <ul className="divide-y rounded-3xl border px-5">
        {people.map((m, i) => {
          const fields = { id: m.member_id, version: m.version };
          const name =
            m.member_name === "Traveler" ||
            people.some(
              (p) =>
                p.member_id !== m.member_id && p.member_name === m.member_name,
            )
              ? m.member_name + " " + (i + 1)
              : m.member_name;
          const next = m.member_role === "viewer" ? "editor" : "viewer";
          return (
            <li
              key={m.member_id}
              className="flex flex-wrap items-center justify-between gap-3 py-4"
            >
              <div className="min-w-0">
                <p className="font-bold wrap-anywhere">
                  {name}
                  {m.is_self ? " (you)" : ""}
                </p>
                <p className="text-sm text-muted-foreground capitalize">
                  {m.member_role}
                </p>
              </div>
              {owner && !m.is_self && (
                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={pending}
                    className="trip-button"
                    aria-label={"Make " + next + " — " + name}
                    onClick={() =>
                      run(next, fields, "Change " + name + " to " + next + "?")
                    }
                  >
                    Make {next}
                  </button>
                  <button
                    disabled={pending}
                    className="trip-button text-destructive"
                    aria-label={"Remove " + name}
                    onClick={() =>
                      run(
                        "remove",
                        fields,
                        "Remove " + name + " from the trip?",
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              )}
              {!owner && m.is_self && (
                <button
                  disabled={pending}
                  className="trip-button text-destructive"
                  onClick={() =>
                    run(
                      "leave",
                      fields,
                      "Leave this trip? You will need another invitation to rejoin.",
                    )
                  }
                >
                  Leave trip
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
