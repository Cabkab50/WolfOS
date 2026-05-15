/* ============================================
   WolfOS — service worker
   Makes the site installable as a PWA and gives it
   basic offline support by caching the shell.
============================================ */

const CACHE = "wolfos-shell-v2";

// Files to pre-cache on install (the "app shell")
const SHELL = [
  "./",
  "./index.html",
  "./try.html",
  "./features.html",
  "./apps.html",
  "./editions.html",
  "./wolfplus.html",
  "./account.html",
  "./performance.html",
  "./security.html",
  "./design.html",
  "./download.html",
  "./styles.css",
  "./script.js",
  "./icon-192.png",
  "./icon-512.png",
  "./manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);

  // Cross-origin (Firebase, Google Fonts, the WolfOS ISO host, etc.) —
  // let the browser handle it. Don't try to cache or proxy it.
  if (url.origin !== self.location.origin) return;

  // Never cache the ISO — it's huge and a one-time download.
  if (url.pathname.endsWith(".iso")) return;

  // The /demo/ folder is its own self-contained Vite app — let it manage
  // its own requests rather than bloating this site's cache with its bundle.
  if (url.pathname.startsWith("/demo/")) return;

  event.respondWith(
    caches.match(event.request).then((hit) => {
      if (hit) return hit;
      return fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(event.request, clone));
          }
          return res;
        })
        .catch(() => caches.match("./index.html"));
    })
  );
});
