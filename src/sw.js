/* Tilawati's service worker: the app keeps working without a network once it has been opened online.
 *
 * The build (vite.config.ts) puts two lines above this file: VERSION (the build) and FILES (every file of the
 * build). Nothing here sends anything anywhere: it only keeps copies of files the app already loads.
 *
 * - The app's files are kept in "tilawati-app-<VERSION>" when this worker installs.
 * - The page itself (navigation): the network first, so a deploy shows at once; its kept copy when offline or slow.
 * - Tilawa's runtime (tilawa.dev/…/runtime/…, versioned paths): kept the first time it loads, then served from the
 *   copy. The model and its reference are not touched: Tilawa keeps them itself (the "tilawa-models" cache).
 * - No skipWaiting: a new version takes over at the next launch, so a page still open never loses the files it
 *   was built with. Old app caches are deleted then.
 */
/* global VERSION, FILES */
const APP = "tilawati-app-" + VERSION;
const RUNTIME = "tilawati-runtime";
const PAGE_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(APP).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("tilawati-app-") && k !== APP).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (req.mode === "navigate" && url.origin === self.location.origin) return event.respondWith(page(req));
  if (url.origin === self.location.origin) return event.respondWith(appFile(req));
  if (url.hostname === "tilawa.dev" && url.pathname.includes("/runtime/")) return event.respondWith(runtimeFile(req));
});

/** The page: the network (up to a few seconds), else the kept index.html. */
async function page(req) {
  const kept = () => caches.open(APP).then((c) => c.match("/index.html", { ignoreVary: true })).then((r) => r || caches.match("/index.html", { ignoreVary: true }));
  try {
    const res = await withTimeout(fetch(req), PAGE_TIMEOUT_MS);
    if (res.ok) return res;
    return (await kept()) || res;
  } catch {
    const r = await kept();
    if (r) return r;
    throw new Error("offline and no kept page");
  }
}

/** The app's own files: the kept copy (by path: a script's or a stylesheet's request headers never miss it), else
 * the network. */
async function appFile(req) {
  const url = new URL(req.url);
  const hit = await caches.match(url.origin + url.pathname, { ignoreVary: true });
  return hit || fetch(req);
}

/** Tilawa's runtime: the kept copy, else the network, kept when it worked. */
async function runtimeFile(req) {
  const cache = await caches.open(RUNTIME);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(req, res.clone());
  return res;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then((v) => (clearTimeout(timer), resolve(v)), (e) => (clearTimeout(timer), reject(e)));
  });
}
