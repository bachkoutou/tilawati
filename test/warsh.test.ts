// Tilawati v2 · Warsh (experimental, VITE_RIWAYAH=warsh): the build reads warsh/data/ in place of public/'s files.
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const data = (f: string) => JSON.parse(readFileSync(path.join(__dirname, "../warsh/data", f), "utf8"));

async function warsh<T>(mod: string): Promise<T> {
  vi.stubEnv("VITE_RIWAYAH", "warsh");
  vi.resetModules();
  return (await import(mod)) as T;
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("the Warsh build", () => {
  it("knows it is the Warsh build; the Hafs build doesn't", async () => {
    expect((await import("../src/riwayah")).WARSH).toBe(false);
    expect((await warsh<typeof import("../src/riwayah")>("../src/riwayah")).WARSH).toBe(true);
  });

  it("keeps the harakat warnings off (Warsh's sounds are mapped to the nearest Hafs ones), and hides the setting", async () => {
    const { loadSettings, saveSettings } = await warsh<typeof import("../src/settings")>("../src/settings");
    expect(loadSettings().harakat).toBe(false);
    saveSettings({ ...loadSettings(), harakat: true });
    expect(loadSettings().harakat).toBe(false);
  });

  it("follows the reference word for word: no merged words as in the Hafs text", async () => {
    const { displayIndex } = await warsh<typeof import("../src/tilawa-demo/lib/quran-words")>("../src/tilawa-demo/lib/quran-words");
    expect(displayIndex(2, 181, 5)).toBe(4);
    expect(displayIndex(8, 6, 7)).toBe(6);
  });

  it("shows as many words per ayah as the engine's reference has", async () => {
    const { indexQuran } = await import("../src/tilawa-demo/lib/quran-words");
    const text = indexQuran(data("quran.json"));
    const ref = data("reference-warsh.json") as { ayahs: { s: number; a: number; w: string[] }[] };
    expect(text.size).toBe(ref.ayahs.length);
    for (const a of ref.ayahs) expect(text.get(`${a.s}:${a.a}`)?.words, `${a.s}:${a.a}`).toEqual(a.w);
  });

  it("draws the mushaf in Scheherazade New (Amiri Quran lacks marks of the Warsh text) with Warsh's basmala", async () => {
    const page = await warsh<typeof import("../src/tilawa-demo/mushaf/page")>("../src/tilawa-demo/mushaf/page");
    expect(page.FONT).toBe('"Scheherazade New"');
    expect(page.BASMALA).toBe(data("quran.json")[0].text_uthmani);
  });

  it("plays its example with Warsh's text and numbering", async () => {
    const { PASSAGES } = await warsh<typeof import("../src/tilawa-demo/example")>("../src/tilawa-demo/example");
    const verses = new Map((data("quran.json") as { surah: number; ayah: number; text_uthmani: string }[]).map((v) => [`${v.surah}:${v.ayah}`, v.text_uthmani]));
    for (const p of PASSAGES) p.ayahs.forEach((t, i) => expect(verses.get(`${p.surah}:${p.from + i}`)?.endsWith(t), `${p.surah}:${p.from + i}`).toBe(true));
  });
});
