// Iris Alcázar V530 — service worker.
// Red primero para recibir cada versión desplegada; la caché solo es
// respaldo sin conexión. Al activarse borra las cachés de versiones
// anteriores para que la PWA instalada no se quede con la vieja.
const CACHE = "novela-ia-v518";
const SHELL = ["./", "./index.html", "./manifest.json", "./icon-v252-192.png", "./icon-v252-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(nombres => Promise.all(nombres.filter(n => n !== CACHE).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", e => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // La comprobación de versión nunca sale de caché ni la llena con
  // copias únicas: siempre red, para ver el despliegue nuevo.
  if (url.pathname.endsWith("/version.json") || url.searchParams.has("actualizacion")) {
    e.respondWith(fetch(req, { cache: "no-store" }));
    return;
  }
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then(hit => hit || caches.match("./index.html")))
  );
});
