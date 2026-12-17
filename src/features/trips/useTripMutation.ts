"use client";

import { useState } from "react";

export function useTripMutation() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function save(form: FormData) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/trips/manage", {
        method: "POST",
        body: form,
      });
      const result = await response.json();
      if (
        response.ok &&
        typeof result.destination === "string" &&
        result.destination.startsWith("/trips")
      ) {
        window.location.assign(result.destination);
        return;
      }
      setError(result.error || "Unable to save. Please try again.");
    } catch {
      setError("Check your connection and try again.");
    }
    setPending(false);
  }
  return { save, pending, error };
}
