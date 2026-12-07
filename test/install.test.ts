import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { dismissedAt, installPlatform, shouldOfferInstall, SNOOZE_MS } from "../src/install";

const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_MODE = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

describe("installPlatform", () => {
  it("tells iPhone Safari, other iPhone browsers, iPad, Android and desktop apart", () => {
    expect(installPlatform(IPHONE_SAFARI, 5)).toBe("ios-safari");
    expect(installPlatform(IPHONE_CHROME, 5)).toBe("ios-other");
    expect(installPlatform(IPAD_DESKTOP_MODE, 5)).toBe("ios-safari"); // iPadOS reports a Mac, with touch
    expect(installPlatform(ANDROID, 5)).toBe("android");
    expect(installPlatform(MAC, 0)).toBe("desktop");
  });
});

describe("shouldOfferInstall", () => {
  const base = { standalone: false, dismissedAt: null, now: 10 * SNOOZE_MS, platform: "ios-safari" as const };

  it("offers it on a phone that hasn't installed the app", () => {
    expect(shouldOfferInstall(base)).toBe(true);
    expect(shouldOfferInstall({ ...base, platform: "android" })).toBe(true);
    expect(shouldOfferInstall({ ...base, platform: "ios-other" })).toBe(true);
  });

  it("never offers it once installed, or on a computer", () => {
    expect(shouldOfferInstall({ ...base, standalone: true })).toBe(false);
    expect(shouldOfferInstall({ ...base, platform: "desktop" })).toBe(false);
  });

  it("waits a while after the user dismissed it", () => {
    expect(shouldOfferInstall({ ...base, dismissedAt: base.now - 1000 })).toBe(false);
    expect(shouldOfferInstall({ ...base, dismissedAt: base.now - SNOOZE_MS - 1 })).toBe(true);
  });
});

describe("dismissedAt", () => {
  it("reads nothing, without throwing, when storage is blocked", () => {
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new DOMException("blocked", "SecurityError"); });
    expect(dismissedAt()).toBeNull();
    get.mockRestore();
  });
});

describe("the install guide, clearer (docs/superpowers/specs/2026-12-04-ios-app-design.md)", () => {
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const setup = (welcome: boolean) => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.stubGlobal("navigator", { ...navigator, userAgent: IPHONE, maxTouchPoints: 5 });
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    document.body.innerHTML = welcome ? '<dialog id="welcome" open></dialog>' : "";
    document.body.dataset.view = "idle";
  };
  const sheet = () => document.querySelector(".install-sheet");

  it("waits for the welcome to close, then shows", async () => {
    setup(true);
    (await import("../src/install")).offerInstall();
    vi.advanceTimersByTime(5000);
    expect(sheet()).toBeNull();
    const w = document.getElementById("welcome") as HTMLDialogElement;
    w.removeAttribute("open");
    w.dispatchEvent(new Event("close"));
    vi.advanceTimersByTime(2000);
    expect(sheet()).not.toBeNull();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("opens at any time from the menu, even just after «Later»", async () => {
    setup(false);
    const install = await import("../src/install");
    install.dismiss(Date.now());
    expect(install.canInstall()).toBe(true);
    install.showInstallSheet();
    expect(sheet()).not.toBeNull();
    expect(sheet()!.textContent).toContain("إضافة إلى الشاشة الرئيسية");
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("is in the More menu, hidden where there's nothing to install", () => {
    const html = readFileSync("index.html", "utf8");
    expect(html).toMatch(/<button id="menu-install" type="button" role="menuitem" hidden>[\s\S]*?data-i18n="install">ثبّت التطبيق</);
    expect(readFileSync("src/tilawa-demo/main.ts", "utf8")).toMatch(/\$\("menu-install"\)\.hidden = !canInstall\(\)/);
  });
});
