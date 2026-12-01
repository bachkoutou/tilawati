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
