import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("the reciting view's top line", () => {
  it("sits below the iPhone's status bar and its fade, not just at the safe area's edge", () => {
    const css = readFileSync("src/tilawa-demo/site.css", "utf8");
    const rule = css.match(/\[data-view="ready"\]\) \.hero \{ min-height: 100svh; padding-top: ([^;]+);/);
    expect(rule?.[1]).toBe("calc(env(safe-area-inset-top) + 12px)");
  });
});
