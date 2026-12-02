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
      addAll: async (rs: Request[]) => {
        for (const r of rs) m.set(key(r), await (globalThis.fetch as typeof fetch)(r));
      },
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

/** Runs the built worker with a fake network: `online` decides whether fetch answers. */
function worker(version: string, files: string[], caches = fakeCaches()) {
  const listeners: Record<string, (e: unknown) => void> = {};
  const net = { online: true, calls: [] as string[] };
  const fetch = vi.fn(async (r: Request | string) => {
    const url = typeof r === "string" ? new URL(r, "https://app.test").href : r.url;
    net.calls.push(url);
    if (!net.online) throw new TypeError("Failed to fetch");
    return new Response(`${version} ${new URL(url).pathname}`);
  });
  const self = { location: new URL("https://app.test/tilawati-sw.js"), addEventListener: (t: string, f: (e: unknown) => void) => (listeners[t] = f), clients: { claim: async () => {} } };
  const g = globalThis as Record<string, unknown>;
  const saved = { fetch: g.fetch };
  g.fetch = fetch;
  // As in a worker: relative URLs are read against the worker's own address.
  const Req = class extends Request { constructor(u: string, o?: RequestInit) { super(new URL(u, "https://app.test"), o); } };
  new Function("self", "caches", "fetch", "Request", swSource(version, files))(self, caches, fetch, Req);
  g.fetch = saved.fetch;
  const lifecycle = async (type: string) => {
    let done: Promise<unknown> = Promise.resolve();
    g.fetch = fetch;
    listeners[type]({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
    g.fetch = saved.fetch;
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

  it("opens and loads the app's files without a network once installed", async () => {
    const w = worker("v1", ["/", "/index.html", "/assets/main-x.js", "/quran.json"]);
    await w.lifecycle("install");
    await w.lifecycle("activate");
    w.net.online = false;
    expect(await w.request("https://app.test/?v=3", "navigate")).toBe("v1 /index.html");
    expect(await w.request("https://app.test/assets/main-x.js")).toBe("v1 /assets/main-x.js");
    expect(await w.request("https://app.test/quran.json")).toBe("v1 /quran.json");
  });

  it("takes the page from the network when online, so a deploy shows at once", async () => {
    const w = worker("v1", ["/", "/index.html"]);
    await w.lifecycle("install");
    expect(await w.request("https://app.test/", "navigate")).toBe("v1 /");
    expect(w.net.calls.at(-1)).toBe("https://app.test/");
  });

  it("keeps Tilawa's runtime the first time, then serves it offline; leaves the model to Tilawa", async () => {
    const w = worker("v1", ["/"]);
    const wasm = "https://tilawa.dev/v2/runtime/ort/1.22.0/ort-wasm-simd-threaded.wasm";
    expect(await w.request(wasm)).toBe("v1 /v2/runtime/ort/1.22.0/ort-wasm-simd-threaded.wasm");
    w.net.online = false;
    expect(await w.request(wasm)).toBe("v1 /v2/runtime/ort/1.22.0/ort-wasm-simd-threaded.wasm");
    expect(await w.request("https://tilawa.dev/v2/models/x/1/model.onnx")).toBeNull();
    expect(w.caches.store.has("tilawati-runtime")).toBe(true);
  });

  it("a new version drops the old app copy, never the runtime or the model", async () => {
    const caches = fakeCaches();
    await (await caches.open("tilawa-models")).put("https://app.test/m", new Response("m"));
    const v1 = worker("v1", ["/"], caches);
    await v1.lifecycle("install");
    await v1.request("https://tilawa.dev/v2/runtime/ort/1/a.wasm");
    const v2 = worker("v2", ["/"], caches);
    await v2.lifecycle("install");
    await v2.lifecycle("activate");
    expect([...caches.store.keys()].sort()).toEqual(["tilawa-models", "tilawati-app-v2", "tilawati-runtime"]);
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
    expect(unregister.old).toHaveBeenCalled();
    expect(deleted).toEqual(["workbox-precache"]);
  });
});
