// Service worker of the web version: keeps a copy of the app so it opens without a connection.
// Not used inside the Android / iOS apps, where the files are already on the device.
const CACHE = "nijiiro-oekaki-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Built files carry a hash in their name and never change: the stored copy is always right.
      if (new URL(request.url).pathname.includes("/assets/")) {
        const stored = await cache.match(request);
        if (stored) return stored;
      }
      // Everything else (the page itself, icons): the newest when online, the stored copy when not.
      try {
        const fresh = await fetch(request);
        if (fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      } catch (error) {
        const stored = await cache.match(request, { ignoreSearch: request.mode === "navigate" });
        if (stored) return stored;
        throw error;
      }
    })(),
  );
});
