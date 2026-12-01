import { afterEach, describe, expect, it, vi } from "vitest";
import { keepAwake } from "../src/wakelock";

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
}

function fakeWakeLock() {
  const sentinels: { released: boolean; release: () => Promise<void> }[] = [];
  const request = vi.fn(async () => {
    const s = { released: false, release: async () => void (s.released = true) };
    sentinels.push(s);
    return s;
  });
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
  return { request, sentinels };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  Reflect.deleteProperty(navigator, "wakeLock");
  setVisibility("visible");
});

describe("keepAwake", () => {
  it("requests a screen wake lock", async () => {
    const f = fakeWakeLock();
    const lock = keepAwake();
    await flush();
    expect(f.request).toHaveBeenCalledWith("screen");
    expect(lock.status()).toBe("held");
    lock.release();
  });

  it("asks again when the page becomes visible again", async () => {
    const f = fakeWakeLock();
    const lock = keepAwake();
    await flush();
    setVisibility("hidden");
    f.sentinels[0].released = true; // the browser drops the lock when the page hides
    setVisibility("visible");
    await flush();
    expect(f.request).toHaveBeenCalledTimes(2);
    lock.release();
  });

  it("stops asking and releases once released", async () => {
    const f = fakeWakeLock();
    const lock = keepAwake();
    await flush();
    lock.release();
    await flush();
    expect(f.sentinels[0].released).toBe(true);
    setVisibility("visible");
    await flush();
    expect(f.request).toHaveBeenCalledTimes(1);
  });

  it("reports unsupported without throwing", () => {
    const lock = keepAwake();
    expect(lock.status()).toBe("unsupported");
    expect(() => lock.release()).not.toThrow();
  });

  it("reports a refused request", async () => {
    const f = fakeWakeLock();
    f.request.mockRejectedValueOnce(new Error("NotAllowedError"));
    const lock = keepAwake();
    await flush();
    expect(lock.status()).toBe("refused");
    lock.release();
  });

  it("holds one lock at most, even when requests overlap", async () => {
    const f = fakeWakeLock();
    const lock = keepAwake();
    setVisibility("hidden");
    setVisibility("visible"); // before the first request resolved
    await flush();
    lock.release();
    await flush();
    expect(f.sentinels.every((s) => s.released)).toBe(true);
  });
});
