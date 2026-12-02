import { describe, expect, it } from "vitest";
import { feedbackUrl, systemName } from "../src/feedback";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

describe("systemName", () => {
  it("names the phone and its iOS: Safari's own version since 26 (the OS one is frozen at 18_7)", () => {
    expect(systemName(IPHONE, 5)).toBe("iPhone, iOS 27.2");
    expect(systemName(IPHONE.replace("Version/27.2", "Version/17.4").replace("18_7", "17_4"), 5)).toBe("iPhone, iOS 17.4");
  });
  it("says only Android when Chrome freezes it (Android 10; K)", () =>
    expect(systemName("Mozilla/5.0 (Linux; Android 10; K) Chrome/130 Mobile", 5)).toBe("Android"));
  it("names ChromeOS", () => expect(systemName("Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)", 0)).toBe("ChromeOS"));
  it("tells an iPad by its touch, behind a Mac user agent", () => expect(systemName(MAC, 5)).toBe("iPad"));
  it("names what else it can, never blank", () => {
    expect(systemName(MAC, 0)).toBe("Mac");
    expect(systemName("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120 Mobile", 5)).toBe("Android 14");
    expect(systemName("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 0)).toBe("Windows");
    expect(systemName("", 0)).toBe("other");
  });
});

describe("feedbackUrl", () => {
  it("opens the bug form with the build and the system filled in", () =>
    expect(feedbackUrl("bug", "f35d883", "iPhone, iOS 18.7")).toBe(
      "https://github.com/bachkoutou/tilawati/issues/new?template=bug.yml&version=f35d883&system=iPhone%2C+iOS+18.7",
    ));
  it("opens the feature form with the build only", () =>
    expect(feedbackUrl("feature", "dev", "Mac")).toBe("https://github.com/bachkoutou/tilawati/issues/new?template=feature.yml&version=dev"));
});
