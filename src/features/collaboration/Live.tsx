"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { forget } from "@/features/offline/storage";
import { Radio } from "lucide-react";

export function Live({ trip, stamp }: { trip: string; stamp: string }) {
  const router = useRouter();
  const [state, setState] = useState("Connecting…");
  const [paused, pause] = useState(false);
  const [update, notify] = useState(false);
  const seen = useRef(stamp);
  const drafts = useRef(new WeakSet<HTMLFormElement>());
  useEffect(() => {
    const dirty = drafts.current;
    function changed(e: Event) {
      if (e.target instanceof HTMLElement) {
        const form = e.target.closest("form");
        if (form) dirty.add(form);
      }
    }
    function submitted(e: Event) {
      if (e.target instanceof HTMLFormElement) dirty.delete(e.target);
    }
    document.addEventListener("input", changed);
    document.addEventListener("submit", submitted, true);
    return () => {
      document.removeEventListener("input", changed);
      document.removeEventListener("submit", submitted, true);
    };
  }, []);
  useEffect(() => {
    if (paused) return;
    let source: EventSource | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let idle: ReturnType<typeof setTimeout>;
    function resetIdle() {
      clearTimeout(idle);
      idle = setTimeout(() => pause(true), 15 * 60 * 1000);
    }
    function refresh() {
      if (
        document.querySelector("dialog[open]") ||
        Array.from(document.forms).some((form) => drafts.current.has(form))
      ) {
        notify(true);
        return;
      }
      notify(false);
      router.refresh();
    }
    function connect() {
      source?.close();
      if (document.hidden) return;
      const stream = new EventSource("/trips/" + trip + "/updates");
      source = stream;
      stream.onmessage = ({ data }) => {
        if (data === "revoked") {
          stream.close();
          void forget(trip)
            .catch(() => {})
            .finally(() => location.replace("/trips"));
          return;
        }
        if (data === "renew") return;
        setState("Live updates");
        if (data === seen.current) return;
        seen.current = data;
        clearTimeout(timer);
        timer = setTimeout(refresh, 350);
      };
      stream.onerror = () => {
        if (stream.readyState === EventSource.CLOSED) {
          stream.close();
          refresh();
          setState("Live updates stopped");
        } else setState("Reconnecting…");
      };
    }
    document.addEventListener("pointerdown", resetIdle);
    document.addEventListener("keydown", resetIdle);
    resetIdle();
    document.addEventListener("visibilitychange", connect);
    connect();
    return () => {
      source?.close();
      clearTimeout(timer);
      clearTimeout(idle);
      document.removeEventListener("pointerdown", resetIdle);
      document.removeEventListener("keydown", resetIdle);
      document.removeEventListener("visibilitychange", connect);
    };
  }, [router, trip, paused]);
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-4 text-xs text-muted-foreground">
      {update && (
        <button
          type="button"
          className="min-h-11 font-bold text-primary"
          onClick={() => {
            if (confirm("Reload the trip and discard unsaved edits?"))
              location.reload();
          }}
        >
          Changes available · Reload
        </button>
      )}
      <button
        type="button"
        className="inline-flex min-h-11 items-center gap-2"
        onClick={() => {
          setState("Connecting…");
          pause(!paused);
        }}
        title={paused ? "Resume live updates" : "Pause live updates"}
      >
        <Radio size={14} />
        {paused ? "Updates paused" : state}
      </button>
    </div>
  );
}
