import { afterEach, describe, expect, it, vi } from "vitest";
import { createAutoHide } from "../src/tilawa-demo/auto-hide";

describe("the bars hide by themselves while reciting (the user's request, 2026-12-15: after 10 s)", () => {
  afterEach(() => vi.useRealTimers());
  it("hides 10 s after they were shown or touched, only while reciting, never with a menu open", () => {
    vi.useFakeTimers();
    const s = { listening: true, menu: false, hidden: 0 };
    const h = createAutoHide(10_000, () => s.listening, () => s.menu, () => s.hidden++);
    h.arm();
    vi.advanceTimersByTime(9_000);
    h.arm(); // touched: 10 s again from now
    vi.advanceTimersByTime(9_000);
    expect(s.hidden).toBe(0);
    vi.advanceTimersByTime(1_000);
    expect(s.hidden).toBe(1);
    s.menu = true; h.arm(); vi.advanceTimersByTime(10_000);
    expect(s.hidden).toBe(1); // a menu open: waits another 10 s
    s.menu = false; vi.advanceTimersByTime(10_000);
    expect(s.hidden).toBe(2);
    s.listening = false; h.arm(); vi.advanceTimersByTime(30_000);
    expect(s.hidden).toBe(2); // paused: the bars stay
    s.listening = true; h.arm(); h.cancel(); vi.advanceTimersByTime(30_000);
    expect(s.hidden).toBe(2);
  });

  it("counts the open notes list as a menu (review)", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("src/tilawa-demo/main.ts", "utf8")).toMatch(/function menuOpen[\s\S]{0,200}notes-wrap/);
  });
});
