/* global self, caches, URL, fetch */
// Only the public, standalone reader and its assets belong in Cache Storage.
// Bump this version whenever a reader asset changes.
const cacheName = "triply-shell-v1";
const files = [
  "/offline.html",
  "/offline.css",
  "/offline/reader.js",
  "/offline/storage.js",
  "/triply-192.png",
  "/triply-512.png",
  "/triply-maskable.png",
  "/apple-touch-icon.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        files.map(
          (path) =>
            new globalThis.Request(path, {
              credentials: "omit",
              cache: "reload",
              redirect: "error",
            }),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("triply-shell-") && key !== cacheName)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.search && files.includes(url.pathname)) {
    event.respondWith(
      caches
        .match(url.pathname, { cacheName })
        .then((found) => found || fetch(request)),
    );
    return;
  }
  if (
    request.mode !== "navigate" ||
    !/^\/(?:|login|settings|trips(?:\/[^/]+(?:\/(?:itinerary|members|expenses|reservations|accommodation|flights|edit))?)?)$/.test(
      url.pathname,
    )
  )
    return;
  // Never persist navigations, RSC payloads, private media or API responses.
  event.respondWith(
    fetch(request).catch(() => caches.match("/offline.html", { cacheName })),
  );
});
