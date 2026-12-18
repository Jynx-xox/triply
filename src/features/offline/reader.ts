import {
  events,
  endpoint,
  forget,
  lifetime,
  readPlans,
  save,
  verify,
  type Row,
  type Snapshot,
  type Selection,
} from "./storage.js";

function element(id: string) {
  const el = document.getElementById(id);
  if (!el) throw Error("Reader unavailable");
  return el;
}
function option(id: string) {
  const el = element(id);
  if (!(el instanceof HTMLInputElement)) throw Error("Invalid option");
  return el;
}
function add(parent: HTMLElement, tag: string, text: string) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
const plan = element("plan"),
  message = element("message"),
  copies = element("copies");
const requested =
  location.pathname === "/offline.html"
    ? location.hash.slice(1)
    : location.pathname.split("/")[2];
const id = requested && /^[0-9a-f-]{36}$/.test(requested) ? requested : "";
const time = (date: number | string) =>
  new Date(date).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
let selected: Snapshot | undefined;
let connected = navigator.onLine;
let busy = false;
let expiration: number | undefined;
let revision = 0;

function renderRows(heading: string, rows?: Row[]) {
  if (!rows) return;
  add(plan, "h2", heading);
  if (!rows.length) add(plan, "p", "No items saved.");
  let previous: string | undefined;
  for (const row of rows) {
    const day = row.day ?? "Unscheduled";
    if (previous !== day) {
      add(
        plan,
        "h3",
        row.day
          ? new Date(row.day).toLocaleDateString(undefined, {
              dateStyle: "full",
              timeZone: "UTC",
            })
          : day,
      );
      previous = day;
    }
    const entry = add(plan, "div", "");
    entry.className = "entry";
    add(entry, "small", row.time + " · " + row.kind);
    add(entry, "strong", row.title);
    if (row.address) add(entry, "span", row.address);
  }
}

function render(copy: Snapshot) {
  plan.replaceChildren();
  const p = copy.plan;
  add(plan, "h1", p.title);
  add(plan, "p", p.destinations.join(" → "));
  add(
    plan,
    "strong",
    p.start + " – " + p.end + " · " + p.zone.replaceAll("_", " "),
  );
  add(plan, "p", "Last synced " + time(copy.synced));
  renderRows("Itinerary", p.activities);
  renderRows("Reservations", p.bookings);
}

function controls() {
  element("status").textContent = connected ? "Online" : "Offline · Read only";
  element("tools").hidden = !id || !connected;
  element("library").hidden = !id;
  element("list").hidden = !!id;
  element("saved").hidden = !selected;
  element("refresh").hidden = !connected;
  const back = element("back");
  back.hidden = !connected;
  back.setAttribute("href", id ? "/trips/" + id : "/trips");
  back.textContent = id ? "← Back to trip" : "← My trips";
  for (const b of document.querySelectorAll("button, input"))
    b.toggleAttribute("disabled", busy);
}

async function load() {
  const run = ++revision;
  connected = navigator.onLine;
  selected = undefined;
  plan.replaceChildren();
  copies.replaceChildren();
  clearTimeout(expiration);
  message.textContent = "Checking downloads…";
  controls();
  let saved: Snapshot[];
  try {
    saved = await readPlans();
    if (connected) {
      const allowed: Snapshot[] = [];
      for (const copy of saved) {
        try {
          if (await verify(copy)) allowed.push(copy);
        } catch {
          connected = false;
          allowed.push(copy);
        }
      }
      saved = allowed;
    }
  } catch {
    message.textContent =
      "Device storage unavailable. Allow site data to use downloads.";
    return;
  }
  if (run !== revision) return;
  message.textContent = "";
  if (saved.length) {
    const expiry = Math.min(
      ...saved.map((p) => Date.parse(p.synced) + lifetime),
    );
    expiration = window.setTimeout(load, Math.max(expiry - Date.now(), 0));
  }
  selected = saved.find((p) => p.id === id);
  if (selected) {
    render(selected);
    for (const [key, value] of Object.entries(selected.selection))
      option(key).checked = value;
    element("sync").textContent =
      "Saved on this device · Last synced " +
      time(selected.synced) +
      " · Expires " +
      time(Date.parse(selected.synced) + lifetime);
  } else if (id && !connected) {
    message.textContent =
      "This trip isn’t saved here. Connect to download it or open All downloads.";
  }
  for (const copy of saved) {
    const card = add(copies, "section", "");
    card.className = "copy";
    const link = add(card, "a", copy.plan.title);
    link.setAttribute("href", "/offline.html#" + copy.id);
    add(card, "p", copy.plan.start + " – " + copy.plan.end);
    add(card, "small", "Last synced " + time(copy.synced));
  }
  if (!saved.length)
    add(
      copies,
      "p",
      "No downloads yet. Open a trip online and choose Offline, print & export.",
    );
  controls();
}

function selection(): Selection {
  return {
    itinerary: option("itinerary").checked,
    reservations: option("reservations").checked,
    addresses: option("addresses").checked,
  };
}
async function fetchCopy(options: Selection): Promise<Snapshot> {
  const fields = new URLSearchParams({ action: "read" });
  for (const [key, value] of Object.entries(options))
    if (value) fields.set(key, "1");
  const response = await fetch(endpoint(id), {
    method: "POST",
    body: fields,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401) {
    await forget();
    await load();
    throw Error("Sign in to access this trip.");
  }
  if (response.status === 403) {
    await forget(id);
    await load();
    throw Error("Trip unavailable.");
  }
  const body = await response.json();
  if (!response.ok) throw Error(body.error || "Could not load this plan.");
  return body;
}
async function act(action: string) {
  if (busy) return;
  if (action === "remove" && !confirm("Remove this download from this device?"))
    return;
  busy = true;
  controls();
  const run = revision;
  try {
    if (action === "remove") {
      await forget(id);
      await load();
      message.textContent = "Download removed.";
      return;
    }
    const choices =
      action === "refresh" && selected ? selected.selection : selection();
    if (!choices.itinerary && !choices.reservations)
      throw Error("Choose a section to include.");
    const persist = action === "save" || action === "refresh";
    if (persist) {
      if (!("serviceWorker" in navigator))
        throw Error(
          "Offline use requires a browser with service workers and a secure connection.",
        );
      await navigator.serviceWorker.register("/sw.js");
      if (
        !(await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((resolve) => setTimeout(() => resolve(null), 10000)),
        ]))
      )
        throw Error(
          "Offline setup is still in progress. Try again in a moment.",
        );
    }
    message.textContent = "Preparing your plan…";
    const copy = await fetchCopy(choices);
    if (run !== revision) return;
    if (persist) {
      await save(copy);
      await load();
      message.textContent =
        action === "save" ? "Saved for offline use." : "Download refreshed.";
    } else if (action === "print") {
      message.textContent = "";
      render(copy);
      window.print();
      if (selected) render(selected);
      else plan.replaceChildren();
    } else {
      const blob = new Blob(
        [JSON.stringify({ ...copy.plan, synced: copy.synced }, null, 2)],
        { type: "application/json" },
      );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "triply-" + copy.plan.start + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      message.textContent = "Export prepared. Keep your file private.";
    }
  } catch (error) {
    message.textContent =
      error instanceof DOMException || error instanceof TypeError
        ? "Unable to finish. Check your connection and available storage."
        : error instanceof Error
          ? error.message
          : "Unable to finish.";
  } finally {
    busy = false;
    controls();
  }
}
for (const name of ["save", "remove", "refresh", "print", "export"])
  element(name).onclick = () => void act(name);
window.addEventListener("hashchange", () => location.reload());
window.addEventListener("online", load);
window.addEventListener("offline", load);
window.addEventListener("pagehide", () => {
  revision++;
  plan.replaceChildren();
  copies.replaceChildren();
  selected = undefined;
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) void load();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !busy) void load();
});
const changes = events();
if (changes) changes.onmessage = () => void load();
void load();
