"use client";
import { useEffect, useRef, useState } from "react";

export function Join({
  signedIn,
  pending,
}: {
  signedIn: boolean;
  pending: boolean;
}) {
  const secret = useRef("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (location.hash) {
      secret.current = location.hash.slice(1);
      history.replaceState(history.state, "", "/join");
    }
    setReady(secret.current ? /^[0-9a-f]{64}$/.test(secret.current) : pending);
  }, [pending]);
  async function submit(action: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/invitations", {
        method: "POST",
        body: new URLSearchParams({ action, secret: secret.current }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error);
        setBusy(false);
        return;
      }
      location.replace(
        action === "join"
          ? "/trips/" + result.trip
          : action === "cancel"
            ? "/trips"
            : "/" + action,
      );
    } catch {
      setError("Check your connection and try again.");
      setBusy(false);
    }
  }
  return (
    <section className="space-y-5 rounded-3xl border p-6">
      <h1 className="text-3xl font-extrabold">Trip invitation</h1>
      <p>
        {ready
          ? "Only accept links from someone you trust. Joining shares your display name with the trip members."
          : "Open the complete invitation link to join."}
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {ready &&
          (signedIn ? (
            <button
              className="trip-button primary"
              disabled={busy}
              onClick={() => submit("join")}
            >
              Join trip
            </button>
          ) : (
            <>
              <button
                className="trip-button primary"
                disabled={busy}
                onClick={() => submit("login")}
              >
                Sign in to join
              </button>
              <button
                className="trip-button"
                disabled={busy}
                onClick={() => submit("register")}
              >
                Create account
              </button>
            </>
          ))}
        <button
          className="trip-button"
          disabled={busy}
          onClick={() => submit("cancel")}
        >
          Cancel
        </button>
      </div>
    </section>
  );
}
