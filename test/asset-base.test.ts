import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_ASSET_BASE } from "../src/asset-base";

describe("where the model comes from", () => {
  it("is Tilawati's own copy of Tilawa's v2 files, not tilawa.dev (it cut model downloads short, 2026-12-04)", () => {
    expect(DEFAULT_ASSET_BASE).toBe("https://pub-e39c6f4b72b441ce96fed85c7bce4293.r2.dev/v2/");
  });

  it("the app and its service worker both use it, unless the build says otherwise", () => {
    for (const f of ["src/tilawa-demo/main.ts", "vite.config.ts"]) {
      const src = readFileSync(f, "utf8");
      expect(src, f).toContain("DEFAULT_ASSET_BASE");
      expect(src, f).not.toMatch(/"https:\/\/tilawa\.dev\/v2\/"/);
    }
  });
});
