// Keeps the app working offline. App files: fresh ones win when there is a connection. Big files that never change are kept after the first download.
const CACHE = "hiiifashion-v2", BIG = "hiiifashion-big-1";
const FILES = ["./", "index.html", "style.css", "app.js", "ui.js", "add.js", "plan.js", "chat.js", "settings.js", "ai.js", "sync.js", "photos.js", "cutout-worker.js", "mask.js", "commands.js", "closet.js", "storage.js", "vendor/anthropic.js", "manifest.webmanifest", "icons/180.png", "icons/192.png", "icons/512.png"];
const isBig = url => /\/(models\/[^/]+|vendor\/ort\.(mjs|wasm))$/.test(url.pathname);
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("hiiifashion-") && k !== CACHE && k !== BIG).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const get = async (e, name) => { const r = await fetch(e.request); if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(name).then(c => c.put(e.request, copy)).catch(() => {})); } return r; };
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (isBig(url)) return e.respondWith(caches.match(e.request).then(hit => hit || get(e, BIG)));
  e.respondWith(get(e, CACHE).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" ? caches.match("index.html") : Response.error())));
});
