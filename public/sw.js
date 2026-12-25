// sw.js - keeps JET working offline, and shows reminder notifications.
// Bump VERSION on every release so old files are removed.

const VERSION = "jet-v3";
const SHELL_CACHE = `${VERSION}-shell`;
const ASSET_CACHE = `${VERSION}-assets`;
const SHELL_URL = "/index.html";
const API_PREFIXES = ["/api/"]; // never cached
const EXTRA_FILES = ["/icon.svg", "/icon-maskable.svg", "/manifest.json"];
const NAV_TIMEOUT_MS = 4000;

const OFFLINE_HTML =
  '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<body style="margin:0;background:#0b1220;color:#e8edf8;font-family:system-ui;padding:24px">' +
  "<h1 style=\"font-size:1.2rem\">JET is offline</h1>" +
  "<p>Open the app once with internet so it can save itself, then it will work without data.</p></body>";

// Saves the app page AND every script/style file it uses, so the first offline open works.
async function precache() {
  const cache = await caches.open(SHELL_CACHE);
  const res = await fetch(SHELL_URL, { cache: "reload" });
  if (!res.ok) throw new Error("Could not load the app page.");
  const html = await res.clone().text();
  await cache.put(SHELL_URL, res);

  const urls = new Set(EXTRA_FILES);
  const re = /(?:src|href)="(\/assets\/[^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) urls.add(m[1]);
  await Promise.all(
    Array.from(urls).map((u) => cache.add(new Request(new URL(u, self.location.href).href, { cache: "reload" })).catch(() => null))
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function shellFallback() {
  return caches
    .match(SHELL_URL)
    .then((cached) => cached || new Response(OFFLINE_HTML, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }));
}

// Network first, but fall back to the saved page if offline or very slow.
function navigate(req) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => shellFallback().then(resolve), NAV_TIMEOUT_MS);
    fetch(req)
      .then((res) => {
        clearTimeout(timer);
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(SHELL_URL, copy)).catch(() => {});
        }
        resolve(res);
      })
      .catch(() => {
        clearTimeout(timer);
        shellFallback().then(resolve);
      });
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (API_PREFIXES.some((p) => url.pathname.startsWith(p))) return;

  if (req.mode === "navigate") {
    event.respondWith(navigate(req));
    return;
  }

  // Static files (JS, CSS, images): saved copy first, then the network.
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === "basic") {
            const copy = res.clone();
            caches.open(ASSET_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => new Response("", { status: 504, statusText: "Offline" }));
    })
  );
});

// Daily reminder notifications (web push).
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "JET reminder", {
      body: data.body || "Time for today's JET task.",
      icon: "/icon.svg",
      badge: "/icon.svg",
      data: { url: data.url || "/#/home" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/#/home";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          if (c.navigate) c.navigate(url).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
