/* DearDiary service worker: offline app shell, cached thumbnails, Android share target. */
const VERSION = "dd-v1";
const SHELL = ["/", "/diary", "/settings"];
const MAX_CACHED_MEDIA = 2 * 1024 * 1024;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) =>
      Promise.all(SHELL.map((u) => fetch(u, { credentials: "same-origin" }).then((r) => r.ok && !r.redirected && cache.put(u, r)).catch(() => {}))),
    ),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("deardiary", 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore("entries", { keyPath: "id" });
      d.createObjectStore("blobs");
      d.createObjectStore("shared", { autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function handleShare(request) {
  const form = await request.formData();
  const files = form.getAll("media").filter((f) => f && typeof f !== "string");
  if (files.length) {
    const d = await openDb();
    await new Promise((resolve, reject) => {
      const tx = d.transaction("shared", "readwrite");
      for (const file of files) tx.objectStore("shared").add({ file, at: Date.now() });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  }
  const params = new URLSearchParams({ shared: "1" });
  for (const k of ["title", "text", "url"]) {
    const v = form.get(k);
    if (typeof v === "string" && v) params.set(k === "title" ? "text" : k, v);
  }
  return Response.redirect(`/?${params}`, 303);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method === "POST" && url.origin === location.origin && url.pathname === "/share") {
    event.respondWith(handleShare(req));
    return;
  }
  if (req.method !== "GET") return;

  // App pages: network first, fall back to the cached shell when offline.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !res.redirected && SHELL.includes(url.pathname)) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(url.pathname, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(url.pathname)) || (await caches.match("/")) || Response.error()),
    );
    return;
  }

  // Built assets and fonts never change for a given URL.
  if (
    (url.origin === location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/"))) ||
    url.hostname === "fonts.gstatic.com" ||
    url.hostname === "fonts.googleapis.com"
  ) {
    event.respondWith(cacheFirst(req));
    return;
  }

  // Thumbnails (and small Drive files) are immutable: keep them for offline viewing.
  if (url.origin === location.origin && url.pathname.startsWith("/api/media/drive/") && !req.headers.has("range")) {
    event.respondWith(cacheFirst(req, MAX_CACHED_MEDIA));
  }
});

async function cacheFirst(req, maxBytes) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  const len = Number(res.headers.get("content-length") || 0);
  if (res.ok && res.status === 200 && (!maxBytes || (len > 0 && len <= maxBytes))) cache.put(req, res.clone());
  return res;
}
