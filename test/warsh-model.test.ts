import { describe, expect, it } from "vitest";
import { MODEL_REGISTRY } from "@tilawa/core";
import { registryFor, WARSH_FULL } from "../src/warsh-model";

describe("the model a riwayah listens with", () => {
  it("Warsh: Riwayat's fine-tuned model in place of Tilawa's full one; the lite one stays", () => {
    const r = registryFor("warsh", null)!;
    const full = r.tiers.find((t) => t.tier === "full")!;
    expect(full.id).toBe("tilawa-v2-full-warsh-run1");
    expect(full.base).toBe("models/tilawa-v2-full-warsh-run1/1/");
    expect(full.bytes).toBe(67805289);
    expect(full.sha256).toBe("d55f2fc3ebd02303bdbe6ac46e3714dfa8902cf1b861fb3651c9fa7cd55edc0c");
    expect(r.tiers.find((t) => t.tier === "lite")).toEqual(MODEL_REGISTRY.tiers.find((t) => t.tier === "lite"));
    expect(WARSH_FULL.manifest.id).toBe(full.id);
  });

  it("Hafs and Qalun keep Tilawa's models", () => {
    expect(registryFor("hafs", null)).toBeUndefined();
    expect(registryFor("qalun", null)).toBeUndefined();
  });

  it("?model=tilawa: Tilawa's own, to compare", () => {
    expect(registryFor("warsh", "tilawa")).toBeUndefined();
  });
});

describe("useModelFor", () => {
  it("swaps the engine's full tier for Warsh, and leaves it for Hafs", async () => {
    const { useModelFor } = await import("../src/warsh-model");
    const before = MODEL_REGISTRY.tiers;
    try {
      expect(useModelFor("hafs", null)).toBe("tilawa-v2-full-c16-l128-int8");
      expect(MODEL_REGISTRY.tiers).toBe(before);
      expect(useModelFor("warsh", null)).toBe("tilawa-v2-full-warsh-run1");
      expect(MODEL_REGISTRY.tiers.find((t) => t.tier === "full")!.id).toBe("tilawa-v2-full-warsh-run1");
    } finally {
      (MODEL_REGISTRY as { tiers: unknown }).tiers = before;
    }
  });
});
