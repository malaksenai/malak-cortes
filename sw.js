const cacheName = "malak-cortes-__REVISION__";
const files = __APP_FILES__;
const assets = new Set(files.filter((file) => file.startsWith("./assets/"))
  .map((file) => new URL(file, self.registration.scope).href));

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(files.map((file) => new Request(new URL(file, self.registration.scope), { cache: "reload" })))
  ));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(
    names.filter((name) => name.startsWith("malak-cortes-") && name !== cacheName)
      .map((name) => caches.delete(name))
  )));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if (assets.has(url.href)) {
      const saved = await cache.match(event.request);
      if (saved) return saved;
    }
    try {
      return await fetch(event.request);
    } catch {
      const saved = await cache.match(event.request);
      if (saved) return saved;
      if (event.request.mode === "navigate") return await cache.match("./index.html") || Response.error();
      return Response.error();
    }
  })());
});
