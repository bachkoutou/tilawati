/* Tilawati's service worker: the app keeps working without a network once it has been opened online.
 *
 * The build (vite.config.ts) puts four lines above this file: VERSION (the build), FILES (every file of the build),
 * RUNTIME_BASE (where Tilawa's ONNX runtime is loaded from, with its version) and RUNTIME_FILES (the runtime's files).
 * Nothing here sends anything anywhere: it only keeps copies of files the app already loads.
 *
 * - When this worker installs: the app's files in "tilawati-app-<VERSION>", and the runtime in
 *   "tilawati-runtime-<its version>" (best effort: also kept the first time the app loads it).
 * - The page and the app's fixed-name files (quran.json, mushaf.json, fonts…): the network first (a few seconds), so
 *   a deploy's page never runs with the previous build's data; the kept copy offline or when slow.
 * - public/warsh-forms.json (826 KB, the Hafs mushaf's check) is one of the app's files: every reader keeps it.
 * - Hashed build files (/assets/…): the kept copy, else the network (their name changes with their content).
 * - Warsh's and Qalun's files (/warsh/…, /qalun/…, ~15 MB each): not kept at install, so Hafs readers never download
 *   them. The network first, each answer kept in "tilawati-warsh" (kept across versions), so each works offline once
 *   it has been opened.
 * - The 1405 print's page fonts and codes (/qcf/…, 46 MB, the bench's experiment): kept as Warsh's files are, each
 *   when first shown.
 * - The model and its reference are not touched: Tilawa keeps them itself (the "tilawa-models" cache).
 * - No skipWaiting: a new version takes over at the next launch. Old app and runtime copies are deleted then.
 */
/* global VERSION, FILES, RUNTIME_BASE, RUNTIME_FILES */
const APP = "tilawati-app-" + VERSION;
// The runtime's address may be relative to the app (VITE_TILAWA_ASSET_BASE), as main.ts reads it.
const RUNTIME_AT = new URL(RUNTIME_BASE, self.location.href).href;
const RUNTIME = "tilawati-runtime-" + RUNTIME_AT.replace(/\/$/, "").split("/").pop();
const WARSH = "tilawati-warsh";
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(APP).then((cache) => Promise.all(FILES.map((f) => keep(cache, f)))),
      // Best effort: a runtime that can't be fetched now is kept when the app first loads it.
      caches.open(RUNTIME).then((cache) => Promise.all(RUNTIME_FILES.map((f) => keep(cache, RUNTIME_AT + f).catch(() => {})))),
    ]),
  );
});

/** Fetches a file and keeps it. A redirected answer (Cloudflare sends /index.html to /) is kept as a plain copy:
 * browsers refuse a redirected response for a page. */
async function keep(cache, url) {
  const res = await fetch(new Request(url, { cache: "reload" }));
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const copy = res.redirected ? new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers }) : res;
  await cache.put(url, copy);
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => (k.startsWith("tilawati-app-") && k !== APP) || (k.startsWith("tilawati-runtime") && k !== RUNTIME))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (req.mode === "navigate") return event.respondWith(networkFirst(req, "/"));
    if (url.pathname.startsWith("/assets/")) return event.respondWith(keptFirst(req));
    if (/^\/(warsh|qalun|qcf)\//.test(url.pathname)) return event.respondWith(warshFile(req, url.pathname));
    return event.respondWith(networkFirst(req, url.pathname));
  }
  if (req.url.startsWith(RUNTIME_AT)) return event.respondWith(runtimeFile(req));
});

/** The kept copy of an app file, by path (a script's or a stylesheet's request headers never miss it). */
function kept(path) {
  return caches.open(APP).then((c) => c.match(path, { ignoreVary: true }));
}

/** The network (up to a few seconds), else the kept copy of `path`. */
async function networkFirst(req, path) {
  try {
    const res = await withTimeout(fetch(req), NETWORK_TIMEOUT_MS);
    if (res.ok) return res;
    return (await kept(path)) || res;
  } catch (e) {
    const r = await kept(path);
    if (r) return r;
    throw e;
  }
}

/** Hashed build files: the kept copy, else the network. */
async function keptFirst(req) {
  return (await kept(new URL(req.url).pathname)) || fetch(req);
}

/** Warsh's and Qalun's files: the network (up to a few seconds), kept for offline; else the kept copy. */
async function warshFile(req, path) {
  const cache = await caches.open(WARSH);
  try {
    const res = await withTimeout(fetch(req), NETWORK_TIMEOUT_MS);
    if (res.ok) {
      // Kept when it can be (storage full on a phone: not kept, but the answer still goes to the page).
      await cache.put(path, res.clone()).catch(() => {});
      return res;
    }
    return (await cache.match(path, { ignoreVary: true })) || res;
  } catch (e) {
    const r = await cache.match(path, { ignoreVary: true });
    if (r) return r;
    throw e;
  }
}

/** Tilawa's runtime: the kept copy, else the network, kept when it worked. */
async function runtimeFile(req) {
  const cache = await caches.open(RUNTIME);
  const hit = await cache.match(req.url, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(req.url, res.clone());
  return res;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then((v) => (clearTimeout(timer), resolve(v)), (e) => (clearTimeout(timer), reject(e)));
  });
}
