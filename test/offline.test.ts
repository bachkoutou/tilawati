// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { cleanupOldClient, type CleanupEnv } from "../src/tilawa-demo/migrate";
import { swFiles, swSource } from "../vite.config";

/** A Cache API in memory: caches by name, entries by URL (the search ignored on request). */
function fakeCaches() {
  const store = new Map<string, Map<string, Response>>();
  const key = (r: Request | string) => (typeof r === "string" ? new URL(r, "https://app.test").href : r.url);
  const open = async (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const m = store.get(name)!;
    return {
      match: async (r: Request | string, o?: { ignoreSearch?: boolean }) => {
        const k = key(r);
        for (const [u, res] of m) if (u === k || (o?.ignoreSearch && u.split("?")[0] === k.split("?")[0])) return res.clone();
        return undefined;
      },
      put: async (r: Request | string, res: Response) => void m.set(key(r), res),
    };
  };
  return {
    store,
    open,
    keys: async () => [...store.keys()],
    delete: async (n: string) => store.delete(n),
    match: async (r: Request | string, o?: { ignoreSearch?: boolean }) => {
      for (const n of store.keys()) {
        const hit = await (await open(n)).match(r, o);
        if (hit) return hit;
      }
      return undefined;
    },
  };
}

const ORT = "https://tilawa.dev/v2/runtime/ort/1.30.0/";

/** Runs the built worker with a fake network: `online` decides whether fetch answers, `version` what it answers
 * (the deployed build), and /index.html answers through a redirect to /, as Cloudflare does. */
function worker(version: string, files: string[], caches = fakeCaches(), runtime = ORT) {
  const listeners: Record<string, (e: unknown) => void> = {};
  const net = { online: true, version, calls: [] as string[], down: [] as string[] };
  const fetch = vi.fn(async (r: Request | string) => {
    const url = typeof r === "string" ? new URL(r, "https://app.test").href : r.url;
    net.calls.push(url);
    if (!net.online || net.down.some((d) => url.startsWith(d))) throw new TypeError("Failed to fetch");
    const res = new Response(`${net.version} ${new URL(url).pathname}`);
    if (url.endsWith("/index.html")) Object.defineProperty(res, "redirected", { value: true });
    return res;
  });
  const self = { location: new URL("https://app.test/tilawati-sw.js"), addEventListener: (t: string, f: (e: unknown) => void) => (listeners[t] = f), clients: { claim: async () => {} } };
  // As in a worker: relative URLs are read against the worker's own address.
  const Req = class extends Request { constructor(u: string, o?: RequestInit) { super(new URL(u, "https://app.test"), o); } };
  new Function("self", "caches", "fetch", "Request", swSource(version, files, runtime))(self, caches, fetch, Req);
  const lifecycle = async (type: string) => {
    let done: Promise<unknown> = Promise.resolve();
    listeners[type]({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  };
  /** The response the worker gives, or null when it lets the request through. */
  const request = async (url: string, mode: RequestMode = "cors") => {
    let answer: Promise<Response> | null = null;
    const request = { url: new URL(url, "https://app.test").href, method: "GET", mode };
    listeners.fetch({ request, respondWith: (p: Promise<Response>) => (answer = p) });
    return answer ? (await answer as Response).text() : null;
  };
  return { caches, net, lifecycle, request };
}

describe("offline", () => {
  it("lists every file of the build, as the app asks for it", () => {
    expect(swFiles(["index.html", "assets/main-x.js", "fonts/a.ttf", "spike.html", "tilawati-sw.js", "quran.json"])).toEqual(
      ["/", "/assets/main-x.js", "/fonts/a.ttf", "/index.html", "/quran.json"],
    );
  });

  it("still gives a Warsh or Qalun file the network sent when the phone can't keep it (storage full)", async () => {
    const caches = fakeCaches();
    const open = caches.open;
    caches.open = async (n: string) => {
      const c = await open(n);
      return n === "tilawati-warsh" ? { ...c, put: async () => { throw new DOMException("full", "QuotaExceededError"); } } : c;
    };
    const w = worker("v1", ["/"], caches);
    expect(await w.request("https://app.test/qalun/reference-qalun.json")).toBe("v1 /qalun/reference-qalun.json");
  });

  it("leaves Warsh's files (~12 MB) out of the install: Hafs readers never download them", () => {
    expect(swFiles(["index.html", "quran.json", "warsh/quran.json", "warsh/fonts/s.woff2", "qalun/quran.json", "site/index.html"])).toEqual(["/", "/index.html", "/quran.json"]);
  });

  it("leaves the 1405 print's page fonts (46 MB) out of the install, and keeps each page's when it is first shown", async () => {
    expect(swFiles(["index.html", "qcf/v1/p3.woff2", "qcf/v1-codes.json"])).toEqual(["/", "/index.html"]);
    const caches = fakeCaches();
    const v1 = worker("v1", ["/"], caches);
    await v1.lifecycle("install");
    expect(await v1.request("https://app.test/qcf/v1/p3.woff2")).toBe("v1 /qcf/v1/p3.woff2");
    v1.net.online = false;
    expect(await v1.request("https://app.test/qcf/v1/p3.woff2")).toBe("v1 /qcf/v1/p3.woff2");
  });

  it("keeps Warsh's files the first time Warsh is opened, then serves them offline, across new versions", async () => {
    const caches = fakeCaches();
    const v1 = worker("v1", ["/"], caches);
    await v1.lifecycle("install");
    expect(await v1.request("https://app.test/warsh/quran.json")).toBe("v1 /warsh/quran.json");
    v1.net.online = false;
    expect(await v1.request("https://app.test/warsh/quran.json")).toBe("v1 /warsh/quran.json");
    const v2 = worker("v2", ["/"], caches);
    await v2.lifecycle("install");
    await v2.lifecycle("activate");
    v2.net.online = false;
    expect(await v2.request("https://app.test/warsh/quran.json")).toBe("v1 /warsh/quran.json");
    v2.net.online = true; // online: the deploy's copy, kept in its place
    expect(await v2.request("https://app.test/warsh/quran.json")).toBe("v2 /warsh/quran.json");
    v2.net.online = false;
    expect(await v2.request("https://app.test/warsh/quran.json")).toBe("v2 /warsh/quran.json");
  });

  it("keeps Qalun's files the same way, once Qalun is opened", async () => {
    const w = worker("v1", ["/"]);
    await w.lifecycle("install");
    expect(await w.request("https://app.test/qalun/quran.json")).toBe("v1 /qalun/quran.json");
    w.net.online = false;
    expect(await w.request("https://app.test/qalun/quran.json")).toBe("v1 /qalun/quran.json");
  });

  it("opens and loads the app's files without a network once installed", async () => {
    const w = worker("v1", ["/", "/index.html", "/assets/main-x.js", "/quran.json"]);
    await w.lifecycle("install");
    await w.lifecycle("activate");
    w.net.online = false;
    expect(await w.request("https://app.test/?v=3", "navigate")).toBe("v1 /");
    expect(await w.request("https://app.test/assets/main-x.js")).toBe("v1 /assets/main-x.js");
    expect(await w.request("https://app.test/quran.json")).toBe("v1 /quran.json");
  });

  it("keeps a redirected page as a plain copy: browsers refuse a redirected answer for a page", async () => {
    const w = worker("v1", ["/", "/index.html"]);
    await w.lifecycle("install");
    const kept = await (await w.caches.open("tilawati-app-v1")).match("/index.html");
    expect(kept!.redirected).toBe(false);
    expect(await kept!.text()).toBe("v1 /index.html");
  });

  it("online, the page and the fixed-name files come from the deploy, never the previous build's copy", async () => {
    const w = worker("v1", ["/", "/quran.json", "/assets/main-x.js"]);
    await w.lifecycle("install");
    w.net.version = "v2";
    expect(await w.request("https://app.test/", "navigate")).toBe("v2 /");
    expect(await w.request("https://app.test/quran.json")).toBe("v2 /quran.json");
    expect(await w.request("https://app.test/assets/main-x.js")).toBe("v1 /assets/main-x.js"); // hashed: same content
  });

  it("keeps Tilawa's runtime while installing, then serves it offline; leaves the model to Tilawa", async () => {
    const w = worker("v1", ["/"]);
    await w.lifecycle("install");
    w.net.online = false;
    expect(await w.request(ORT + "ort-wasm-simd-threaded.jsep.wasm")).toBe("v1 /v2/runtime/ort/1.30.0/ort-wasm-simd-threaded.jsep.wasm");
    expect(await w.request(ORT + "ort-wasm-simd-threaded.jsep.mjs")).toBe("v1 /v2/runtime/ort/1.30.0/ort-wasm-simd-threaded.jsep.mjs");
    expect(await w.request("https://tilawa.dev/v2/models/x/1/model.onnx")).toBeNull();
  });

  it("installs even when the runtime can't be fetched, and keeps it the first time the app loads it", async () => {
    const base = "https://cdn.test/v2/runtime/ort/1.30.0/"; // another asset base (VITE_TILAWA_ASSET_BASE)
    const w = worker("v1", ["/"], fakeCaches(), base);
    w.net.down = [base];
    await w.lifecycle("install");
    expect(await w.caches.match("/", {})).toBeDefined(); // the app is kept all the same
    w.net.down = [];
    expect(await w.request(base + "a.wasm")).toBe("v1 /v2/runtime/ort/1.30.0/a.wasm");
    w.net.online = false;
    expect(await w.request(base + "a.wasm")).toBe("v1 /v2/runtime/ort/1.30.0/a.wasm");
    expect(await w.request(ORT + "a.wasm")).toBeNull(); // not this build's runtime: let through
  });

  it("a new version drops the old app and runtime copies, never the model", async () => {
    const caches = fakeCaches();
    await (await caches.open("tilawa-models")).put("https://app.test/m", new Response("m"));
    const v1 = worker("v1", ["/"], caches);
    await v1.lifecycle("install");
    const v2 = worker("v2", ["/"], caches, "https://tilawa.dev/v2/runtime/ort/1.31.0/");
    await v2.lifecycle("install");
    await v2.lifecycle("activate");
    expect([...caches.store.keys()].sort()).toEqual(["tilawa-models", "tilawati-app-v2", "tilawati-runtime-1.31.0"]);
  });

  it("the old demo's cleanup keeps Tilawati's worker and copies", async () => {
    const unregister = { own: vi.fn(async () => true), old: vi.fn(async () => true) };
    const reg = (url: string, f: () => Promise<boolean>) => ({ active: { scriptURL: url }, unregister: f }) as unknown as ServiceWorkerRegistration;
    const deleted: string[] = [];
    const env: CleanupEnv = {
      serviceWorker: { getRegistrations: async () => [reg("https://app.test/tilawati-sw.js", unregister.own), reg("https://app.test/sw.js", unregister.old)] },
      caches: { keys: async () => ["tilawa-models", "tilawati-app-v1", "tilawati-runtime", "workbox-precache"], delete: async (k: string) => (deleted.push(k), true) },
    };
    await cleanupOldClient(env);
    expect(unregister.own).not.toHaveBeenCalled();
    // One registration, the old demo's worker active and ours waiting: kept.
    const shared = { active: { scriptURL: "https://app.test/sw.js" }, waiting: { scriptURL: "https://app.test/tilawati-sw.js" }, unregister: vi.fn(async () => true) };
    await cleanupOldClient({ serviceWorker: { getRegistrations: async () => [shared as unknown as ServiceWorkerRegistration] } });
    expect(shared.unregister).not.toHaveBeenCalled();
    expect(unregister.old).toHaveBeenCalled();
    expect(deleted).toEqual(["workbox-precache"]);
  });

  it("leaves a registration with no worker yet: just registered, nothing says it's the old demo's", async () => {
    const fresh = { active: null, waiting: null, installing: null, unregister: vi.fn(async () => true) };
    const old = { active: { scriptURL: "https://app.test/sw.js" }, waiting: null, installing: null, unregister: vi.fn(async () => true) };
    const r = await cleanupOldClient({ serviceWorker: { getRegistrations: async () => [fresh, old] as unknown as ServiceWorkerRegistration[] } });
    expect(fresh.unregister).not.toHaveBeenCalled();
    expect(old.unregister).toHaveBeenCalled();
    expect(r.serviceWorkers).toBe(1);
  });
});
