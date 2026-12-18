// This module also ships in the static reader. Keep it free of Next.js dependencies.
export type Selection = {
  itinerary: boolean;
  reservations: boolean;
  addresses: boolean;
};
export type Row = {
  title: string;
  kind: string;
  day: string | null;
  time: string;
  address?: string;
};
export type Plan = {
  title: string;
  destinations: string[];
  start: string;
  end: string;
  zone: string;
  activities?: Row[];
  bookings?: Row[];
};
export type Snapshot = {
  id: string;
  version: string;
  stamp: string;
  synced: string;
  selection: Selection;
  bookingIds: string[];
  plan: Plan;
};

export const lifetime = 7 * 24 * 60 * 60 * 1000;
const channel = "triply-downloads";
const storeName = "plans";

function transaction<T>(
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("triply-offline", 1);
    open.onupgradeneeded = () =>
      open.result.createObjectStore(storeName, { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(storeName, "readwrite");
      const request = operation(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}

// A single sender per window keeps a write from retriggering its own reader.
let bus: BroadcastChannel | undefined;
export function events() {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined")
    return;
  bus ??= new BroadcastChannel(channel);
  return bus;
}
function broadcast() {
  events()?.postMessage("changed");
}

export async function forget(id?: string) {
  await transaction((store) => (id ? store.delete(id) : store.clear()));
  broadcast();
}

export async function readPlans(): Promise<Snapshot[]> {
  const saved: Snapshot[] = await transaction((store) => store.getAll());
  const now = Date.now();
  const valid: Snapshot[] = [];
  for (const copy of saved) {
    if (Date.parse(copy.synced) + lifetime > now) valid.push(copy);
    else await forget(copy.id);
  }
  return valid.sort((a, b) => b.synced.localeCompare(a.synced));
}

export function endpoint(id: string) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error("Invalid trip.");
  return "/trips/" + id + "/snapshot";
}

export async function verify(copy: Snapshot) {
  const response = await fetch(endpoint(copy.id), {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({
      action: "verify",
      stamp: copy.stamp,
      version: copy.version,
      bookings: JSON.stringify(copy.bookingIds),
    }),
  });
  if (response.status === 401) {
    await forget();
    return false;
  }
  if (
    response.status === 403 ||
    response.status === 404 ||
    response.status === 409
  ) {
    await forget(copy.id);
    return false;
  }
  if (!response.ok) throw Error("Access check unavailable.");
  return true;
}

export async function save(copy: Snapshot) {
  // Revalidate after fetching and before committing. Never persist a partial response.
  if (!(await verify(copy))) throw Error("Access changed. Return to My trips.");
  await transaction((store) => store.put(copy));
  broadcast();
}
