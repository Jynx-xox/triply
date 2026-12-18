"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { forget, readPlans, verify } from "./storage";

type InstallPrompt = { prompt: () => Promise<unknown> };
function canPrompt(e: Event): e is Event & InstallPrompt {
  return "prompt" in e && typeof e.prompt === "function";
}
let prompt: InstallPrompt | undefined;

export function Device() {
  // Moving between sections of the same trip needn't recheck every download.
  // Check on trip changes, account transitions, restore and reconnect.
  const path = usePathname().split("/").slice(0, 3).join("/");
  const [offline, setOffline] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => setFailed(true));
    }
    function remember(e: Event) {
      if (canPrompt(e)) {
        e.preventDefault();
        prompt = e;
      }
    }
    window.addEventListener("beforeinstallprompt", remember);
    return () => window.removeEventListener("beforeinstallprompt", remember);
  }, []);
  useEffect(() => {
    async function check() {
      setOffline(!navigator.onLine);
      if (!navigator.onLine) return;
      if (path === "/login" || path === "/register") {
        await forget();
        return;
      }
      for (const copy of await readPlans()) {
        // A transient failure on one trip mustn't skip revocation checks on others.
        await verify(copy).catch(() => false);
      }
    }
    function sync() {
      void check().catch(() => {});
    }
    function block(e: Event) {
      if (!navigator.onLine) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOffline(true);
      }
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) sync();
    }
    sync();
    window.addEventListener("pageshow", restore);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    document.addEventListener("submit", block, true);
    return () => {
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      document.removeEventListener("submit", block, true);
    };
  }, [path]);
  if (!offline && !failed) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-2 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[1002] mx-auto flex max-w-md flex-wrap items-center justify-center gap-x-3 rounded-xl bg-foreground px-4 py-2 text-sm font-semibold text-background shadow-lg md:bottom-4"
    >
      {offline ? (
        <>
          Offline · Changes can’t be saved
          <a
            href="/offline.html"
            className="inline-flex min-h-11 items-center text-inherit underline"
          >
            Open downloads
          </a>
        </>
      ) : (
        "Offline access unavailable. Reload to try again."
      )}
    </div>
  );
}

export function Install() {
  const [help, show] = useState(false);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    function done() {
      setInstalled(true);
      prompt = undefined;
    }
    const standalone = window.matchMedia("(display-mode: standalone)");
    if (standalone.matches) queueMicrotask(done);
    window.addEventListener("appinstalled", done);
    return () => window.removeEventListener("appinstalled", done);
  }, []);
  async function install() {
    const current = prompt;
    prompt = undefined;
    if (!current) {
      show(true);
      return;
    }
    try {
      await current.prompt();
    } catch {
      show(true);
    }
  }
  return (
    <section className="mt-8 space-y-3 border-t pt-6">
      <h2 className="text-xl font-bold">Triply on this device</h2>
      <p className="text-sm text-muted-foreground">
        Open a trip to download a read-only plan. Signing out removes downloads
        from this browser.
      </p>
      {installed ? (
        <p>Installed</p>
      ) : (
        <button className="trip-button" onClick={install}>
          Install Triply
        </button>
      )}
      {help && !installed && (
        <p role="status" className="text-sm">
          On iPhone or iPad, open Triply in Safari and choose Share → Add to
          Home Screen. In other compatible browsers, choose Install app or Add
          to Home Screen from the browser menu.
        </p>
      )}
    </section>
  );
}
