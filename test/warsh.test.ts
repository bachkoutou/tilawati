// The Warsh mushaf (experimental, chosen in the app: src/riwayah.ts): Warsh's files, warsh/data/, served under /warsh/.
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const data = (f: string) => JSON.parse(readFileSync(path.join(__dirname, "../warsh/data", f), "utf8"));

async function warsh<T>(mod: string): Promise<T> {
  localStorage.setItem("tilawati-riwayah", "warsh");
  vi.resetModules();
  return (await import(mod)) as T;
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("the Warsh mushaf", () => {
  it("knows Warsh is chosen; Hafs doesn't", async () => {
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
    const { forFont } = await import("../src/riwayah");
    for (const a of ref.ayahs) expect(text.get(`${a.s}:${a.a}`)?.words, `${a.s}:${a.a}`).toEqual(a.w.map(forFont));
  });

  it("draws the mushaf in the King Fahd Complex's Hafs font (the Madinah naskh everyone reads, with the marks: the imala and tasheel dots, iqlab, the tanwin forms) with Warsh's basmala", async () => {
    const page = await warsh<typeof import("../src/tilawa-demo/mushaf/page")>("../src/tilawa-demo/mushaf/page");
    expect(page.FONT).toBe('"KFGQPC Hafs"');
    // The pages worker loads this file under FONT's name: the font the main thread measures and lights words with.
    expect(page.FONT_FILE).toBe("/warsh/fonts/kfgqpc-hafs-18.woff2");
    expect(readFileSync(path.join(__dirname, "../warsh/data", page.FONT_FILE!.replace(/^\/warsh/, ""))).length).toBeGreaterThan(80_000);
    expect(page.BASMALA).toBe(data("quran.json")[0].text_uthmani);
  });

  it("ends an ayah with its number alone, which the KFGQPC font draws in the mushaf's rosette; the header and the page number in Scheherazade New, plain digits", async () => {
    const page = await warsh<typeof import("../src/tilawa-demo/mushaf/page")>("../src/tilawa-demo/mushaf/page");
    expect(page.ayahEnd(17)).toBe("١٧");
    expect(page.HEAD_FONT).toBe('"Scheherazade New"');
    expect(page.HEAD_FONT_FILE).toBe("/warsh/fonts/scheherazade-new-regular.woff2");
  });

  it("numbers al-Fatiha as the Warsh mushaf: the basmala unnumbered, then 1 to 7 (the engine counts the basmala as 1:1)", async () => {
    const { shownAyah } = await warsh<typeof import("../src/riwayah")>("../src/riwayah");
    expect([1, 2, 8].map((a) => shownAyah(1, a))).toEqual([0, 1, 7]);
    expect(shownAyah(2, 1)).toBe(1);
    localStorage.clear();
    vi.resetModules();
    expect((await import("../src/riwayah")).shownAyah(1, 1)).toBe(1); // Hafs: as today
  });

  it("plays its example with Warsh's text and numbering", async () => {
    const { PASSAGES } = await warsh<typeof import("../src/tilawa-demo/example")>("../src/tilawa-demo/example");
    const verses = new Map((data("quran.json") as { surah: number; ayah: number; text_uthmani: string }[]).map((v) => [`${v.surah}:${v.ayah}`, v.text_uthmani]));
    for (const p of PASSAGES) p.ayahs.forEach((t, i) => expect(verses.get(`${p.surah}:${p.from + i}`)?.endsWith(t), `${p.surah}:${p.from + i}`).toBe(true));
  });
});
