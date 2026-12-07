import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

/** Tilawati as an iPhone app (Capacitor, docs/superpowers/specs/2026-12-04-ios-app-design.md): the same page, inside the
 * app, with the web-only parts off. */
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("NATIVE: inside the iPhone app", () => {
  it("is false in a browser", async () => {
    expect((await import("../src/native")).NATIVE).toBe(false);
  });

  it("is true where Capacitor's bridge says so", async () => {
    vi.stubGlobal("Capacitor", { isNativePlatform: () => true });
    expect((await import("../src/native")).NATIVE).toBe(true);
  });

  it("is true on the app's own address, capacitor://", async () => {
    vi.stubGlobal("location", new URL("capacitor://localhost/"));
    expect((await import("../src/native")).NATIVE).toBe(true);
  });

  it("registers no service worker in the app (the files are inside it)", () => {
    expect(readFileSync("src/tilawa-demo/main.ts", "utf8")).toMatch(/if \(import\.meta\.env\.PROD && !NATIVE && "serviceWorker" in navigator\)/);
  });

  it("never offers «Add to Home Screen» in the app", async () => {
    const { shouldOfferInstall, SNOOZE_MS } = await import("../src/install");
    const base = { standalone: false, dismissedAt: null, now: 10 * SNOOZE_MS, platform: "ios-safari" as const };
    expect(shouldOfferInstall({ ...base, native: false })).toBe(true);
    expect(shouldOfferInstall({ ...base, native: true })).toBe(false);
  });
});
