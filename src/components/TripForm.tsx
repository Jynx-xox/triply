"use client";
import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";

export function TripForm({
  path,
  fields,
  children,
  label,
  confirm,
  primary,
  onSaved,
  disabled = false,
  className = "",
}: {
  path: string;
  fields: Record<string, string | number>;
  children?: ReactNode;
  label: string;
  confirm?: string;
  primary?: boolean;
  onSaved?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  return (
    <form
      className={className}
      method="post"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy || disabled || (confirm && !window.confirm(confirm))) return;
        const el = e.currentTarget;
        const data = new FormData(el);
        for (const [key, value] of Object.entries(fields))
          data.set(key, String(value));
        const file = data.get("file");
        if (file instanceof File && file.size > 2000000) {
          setError("Choose a file up to 2 MB.");
          return;
        }
        setNotice("");
        setError("");
        start(async () => {
          try {
            const result = await fetch(path, { method: "POST", body: data });
            const body = await result.json();
            if (!result.ok) {
              setError(body.error || "Change failed.");
              return;
            }
            if (fields.action === "attach") el.reset();
            if (["refresh", "search", "attach"].includes(String(fields.action)))
              setNotice(body.message);
            onSaved?.();
            router.refresh();
          } catch {
            setError(
              "Couldn’t confirm this change. Reload and check before trying again.",
            );
          }
        });
      }}
    >
      {children}
      <button
        type="submit"
        className={
          "trip-button " +
          (primary ? "primary" : confirm ? "text-destructive" : "")
        }
        disabled={busy || disabled}
      >
        {busy ? "Working…" : label}
      </button>
      {error && (
        <p className="mt-2 max-w-sm text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p
          className="mt-2 max-w-sm text-sm text-muted-foreground"
          role="status"
        >
          {notice}
        </p>
      )}
    </form>
  );
}
