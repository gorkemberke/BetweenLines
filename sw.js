const cacheName = "betweenlines-app-v14";
const entry = new URL("betwen-lines.html", self.registration.scope).href;
const offlinePage = new URL("offline.html", self.registration.scope).href;
const assets = ["betwen-lines.html", "offline.html", "reading.css?v=10", "compose.css?v=1", "reading-hero.svg", "quote-image.js?v=2", "manifest.webmanifest", "icons/icon-180.png",
  "icons/icon-192.png", "icons/icon-512.png"].map(path => new URL(path, self.registration.scope).href);
const navigationPaths = ["", "index.html", "betwen-lines.html"].map(path =>
  new URL(path, self.registration.scope).pathname
);
const onlinePaths = ["community.html", "account.html"].map(path =>
  new URL(path, self.registration.scope).pathname
);

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    assets.map(url => new Request(url, {cache:"reload"}))
  )));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith("betweenlines-app-") && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && navigationPaths.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      try {
        const response = await fetch(request);
        if (url.pathname === new URL(entry).pathname && response.ok) {
          try {
            await cache.put(entry, response.clone());
          } catch {
            // The online response is still usable when the cache is full.
          }
        }
        return response;
      } catch {
        return (await cache.match(entry)) ?? Response.error();
      }
    })());
  } else if (request.mode === "navigate" && onlinePaths.includes(url.pathname)) {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        return (await caches.match(offlinePage)) ?? Response.error();
      }
    })());
  } else if (assets.includes(url.href)) {
    event.respondWith(caches.open(cacheName).then(async cache =>
      (await cache.match(request)) ?? fetch(request)
    ));
  }
});
