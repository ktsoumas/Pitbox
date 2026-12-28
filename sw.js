// Pitbox service worker: φορτώνει πάντα πρώτα από το δίκτυο (για να μην μένουν παλιές εκδόσεις)
// και χρησιμοποιεί την αποθηκευμένη έκδοση μόνο όταν δεν υπάρχει σύνδεση.
const CACHE = "pitbox-v1";
const SHELL = ["./", "index.html", "style.css", "app.js", "coach.js", "icon.svg", "icon-192.png", "manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const cdn = url.hostname === "cdn.jsdelivr.net" || url.hostname.endsWith("fonts.googleapis.com") || url.hostname.endsWith("fonts.gstatic.com");
  // Supabase, Strava κ.λπ.: ποτέ από cache
  if (!sameOrigin && !cdn) return;
  // Το config.js πάντα φρέσκο
  if (sameOrigin && url.pathname.endsWith("config.js")) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: sameOrigin }).then((r) => r || caches.match("index.html")))
  );
});
