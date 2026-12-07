/** The model each riwayah listens with (the user's decision, 2026-12-06: two models). Hafs, and Qalun for now, keep
 * Tilawa's. Warsh gets Riwayat's: Tilawa's full model fine-tuned on Warsh (github.com/bachkoutou/riwayat, train/;
 * first run 2026-12-06, on an unheard Warsh voice 0.75% of sounds read wrong where Tilawa's reads 2.35%; the third,
 * 2026-12-07, also trained on Hafs labeled as Hafs: on Minshawy's Hafs, a voice it never heard, 75% of the vowel
 * differences caught where the first caught 60%, false reds unchanged; its Warsh 0.93% where the first's 0.83%). Same size
 * and engine; served from our copy (src/asset-base.ts) and checked by size and sha256 like Tilawa's. It takes the full
 * tier's place; the lite tier stays Tilawa's. `?model=tilawa` keeps Tilawa's, to compare. */
import { MODEL_REGISTRY } from "@tilawa/core";
import manifest from "./warsh-model-manifest.json";

type Registry = typeof MODEL_REGISTRY;
type Tier = Registry["tiers"][number];

export const WARSH_FULL = {
  tier: "full",
  id: manifest.id,
  version: "1",
  base: `models/${manifest.id}/1/`,
  bytes: manifest.bytes,
  sha256: manifest.sha256,
  supported: manifest.supported,
  note: "Riwayat: Tilawa v2 full fine-tuned on Warsh (CC BY 4.0 base)",
  manifest,
} as unknown as Tier & { manifest: typeof manifest };

export function registryFor(riwayah: string, choice: string | null): Registry | undefined {
  if (riwayah !== "warsh" || choice === "tilawa") return undefined;
  return { ...MODEL_REGISTRY, tiers: MODEL_REGISTRY.tiers.map((t) => (t.tier === "full" ? WARSH_FULL : t)) };
}

/** Makes the engine load this riwayah's model. Tilawa's createTilawa has no registry option: it reads the shipped v2
 * registry, so its tier list is swapped in place before the engine starts. Returns the full tier's model id. */
export function useModelFor(riwayah: string, choice: string | null): string {
  const r = registryFor(riwayah, choice);
  if (r) (MODEL_REGISTRY as { tiers: Tier[] }).tiers = r.tiers;
  return (r ?? MODEL_REGISTRY).tiers.find((t) => t.tier === "full")!.id;
}
