/* Mi Kiosco — Service Worker v2.1
   Full offline support with app shell caching.
   Network-first for app code, stale-while-revalidate for CDNs.
   Navigations: network-first with index.html fallback.
   Skips Google SSO and Googleusercontent. */

const CACHE_VERSION = "mi-kiosco-v86";
const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./tailwind-compiled.css",
  "./db.js",
  "./licencia.js",
  "./negocio.js",
  "./tienda-comun.js",
  "./tienda.js",
  "./qr.js",
  "./cartel.js",
  "./tienda.html",
  "./equipo.html",
  "./equipo.js",
  "./app.js",
  "./manifest.json",
  "./404.html",
  "./privacy.html",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/favicon.ico"
];

// Librerías externas: se guardan al instalar para que la caja abra sin internet.
const CDN = [
  "https://unpkg.com/dexie@3.2.7/dist/dexie.js",
  "https://unpkg.com/vue@3.4.38/dist/vue.global.js",
  "https://cdn.jsdelivr.net/npm/chart.js@3.9.1/dist/chart.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css",
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/webfonts/fa-solid-900.woff2",
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/webfonts/fa-brands-400.woff2"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((c) => Promise.all([
      c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))),
      Promise.allSettled(CDN.map((u) => c.add(u)))
    ])).catch((err) => {
      console.warn("SW install partial failure:", err);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never cache Google SSO or user content
  if (url.hostname.includes("accounts.google.com") || url.hostname.includes("googleusercontent.com")) return;

  // Navigation requests: network-first, shell fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request.url, { cache: 'no-cache' })
        .then((res) => {
          // Solo la caja se guarda como index; la tienda y privacidad no deben pisarla.
          if (res.ok) {
            const copy = res.clone();
            const clave = /\/(index\.html)?$/.test(url.pathname) ? "./index.html" : url.origin + url.pathname;
            caches.open(CACHE_VERSION).then((c) => c.put(clave, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(url.origin + url.pathname).then((p) => p || caches.match("./index.html")).then((r) => r || caches.match("./"))
        )
    );
    return;
  }

  // Archivos propios. El programa (js, css, html) va primero a la red para que
  // pantalla y código sean siempre de la misma versión; las imágenes, de la copia.
  if (url.origin === self.location.origin) {
    const esImagen = request.destination === 'image';
    event.respondWith(
      caches.match(request, { ignoreSearch: !esImagen }).then((cached) => {
        const network = fetch(request, esImagen ? {} : { cache: 'no-cache' }).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(request, copy));
          }
          return res;
        }).catch(() => cached);
        if (esImagen || !cached) return cached || network;
        // Con señal muy floja no se deja esperando: a los 5 segundos sale la copia.
        const espera = new Promise((listo) => setTimeout(() => listo(cached), 5000));
        return Promise.race([network, espera]);
      })
    );
    return;
  }

  // Cross-origin (CDNs, demo images): stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => {
          if (res.ok || res.type === "opaque") {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
