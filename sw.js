// Offline + instant loading for the installed app. Our own files are served from the cache right
// away and refreshed in the background, so the app opens instantly and updates on the next open.
const CACHE = "clearsky-v12";
const SHELL = ["today.html", "products.html", "start.html", "account.html", "pricing.html", "index.html", "about.html", "styles.css", "landing.js",
  "today.js", "daily.js", "goals.js", "tour.js", "resultsui.js", "body.js", "checkin.js", "insights.js", "products-page.js", "plan.js", "products.js", "programs.js", "snapshot.js", "barber.js", "engine.js", "sync.js", "auth.js",
  "config.js", "lock.js", "aihair.js", "share.js", "pwa.js", "region.js", "manifest.webmanifest", "icons/icon-192.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return; // never touch accounts, payments or models
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: req.mode === "navigate" });
    const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit || c.match("today.html"));
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
