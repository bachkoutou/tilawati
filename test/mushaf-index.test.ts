// The mushaf's index (the user's request, 2026-12-07): start from a surah, a juz', or on Warsh and Qalun an eighth of
// a hizb (thumn), from a list that opens from its own button.
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Letters only: the KFGQPC surah names carry their harakat. */
const bare = (s: string) => s.replace(/[\u064B-\u0652\u0670]/g, "");
const read = (dir: string, f: string) => JSON.parse(readFileSync(path.join(__dirname, "..", dir, f), "utf8"));

async function as<T>(riwayah: string, mod: string): Promise<T> {
  localStorage.setItem("tilawati-riwayah", riwayah);
  vi.resetModules();
  return (await import(mod)) as T;
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.resetModules());

async function warshIndex() {
  const { indexQuran } = await as<typeof import("../src/tilawa-demo/lib/quran-words")>("warsh", "../src/tilawa-demo/lib/quran-words");
  const { buildIndex } = await import("../src/mushaf-index");
  return buildIndex(indexQuran(read("warsh/data", "quran.json")), read("warsh/data", "mushaf.json"));
}

describe("the index", () => {
  it("lists the 114 surahs: name, number, page; each starts at its first ayah", async () => {
    const idx = await warshIndex();
    expect(idx.surahs).toHaveLength(114);
    expect(idx.surahs[0]).toMatchObject({ number: 1, surah: 1, ayah: 1, page: 1, index: 0 });
    expect(bare(idx.surahs[0].label)).toBe("الفاتحة");
    expect(idx.surahs[1]).toMatchObject({ number: 2, surah: 2, ayah: 1, page: 2 });
    expect(bare(idx.surahs[19].label)).toBe("طه");
    expect(idx.surahs[113].surah).toBe(114);
  });

  it("lists the 30 juz', each with its first words and its place", async () => {
    const idx = await warshIndex();
    expect(idx.juz).toHaveLength(30);
    expect(idx.juz[0]).toMatchObject({ number: 1, surah: 1, page: 1 });
    expect(idx.juz[1]).toMatchObject({ number: 2, surah: 2 });
    expect(bare(idx.juz[1].detail)).toContain("البقرة");
    expect(idx.juz[1].label.split(" ").length).toBeLessThanOrEqual(4); // its first words
  });

  it("on Warsh, lists the athman the mushaf marks, under their juz', each by its first words", async () => {
    const idx = await warshIndex();
    expect(idx.athman).not.toBeNull();
    expect(idx.athman!).toHaveLength(30);
    expect(idx.athman![1].juz).toBe(2);
    expect(idx.athman![1].entries).toHaveLength(16); // al-Baqara's second juz': every eighth marked
    expect(idx.athman![0].entries.slice(1, 3).map((e) => `${e.surah}:${e.ayah}`)).toEqual(["2:16", "2:25"]);
    const all = idx.athman!.flatMap((g) => g.entries.map((e) => e.index));
    expect(all).toEqual([...all].sort((a, b) => a - b));
  });

  it("on Hafs, no athman (its file has none)", async () => {
    const { indexQuran } = await as<typeof import("../src/tilawa-demo/lib/quran-words")>("hafs", "../src/tilawa-demo/lib/quran-words");
    const { buildIndex } = await import("../src/mushaf-index");
    const idx = buildIndex(indexQuran(read("public", "quran.json")), read("public", "mushaf.json"));
    expect(idx.athman).toBeNull();
    expect(idx.surahs).toHaveLength(114);
    expect(idx.juz).toHaveLength(30);
  });
});

describe("the index page", () => {
  const html = readFileSync("index.html", "utf8");
  beforeEach(() => {
    document.documentElement.innerHTML = html.slice(html.indexOf("<head"), html.lastIndexOf("</html>")).replace(/<script[\s\S]*?<\/script>/g, "");
  });

  it("opens from a button at the top of reading mode and from the bar, second after ▶; the sessions in the bar, a new session from their page (the user's request, 2026-12-11)", () => {
    expect(document.querySelector(".place-row #btn-index")).not.toBeNull();
    const bar = [...document.querySelectorAll("#tabbar > ul > li > button")].map((b) => b.id);
    // Reading beside reciting (the user's request, 2026-12-13): القراءة in the bar, after ▶, out of More.
    expect(bar).toEqual(["tab-play", "tab-reading", "tab-index", "tab-sessions", "tab-more"]);
    expect(document.querySelector("#more-menu #menu-reading")).toBeNull();
    expect(document.querySelector("#more-menu #menu-index")).toBeNull();
    expect(document.querySelector("#more-menu #menu-sessions")).toBeNull();
    expect(document.querySelector("#more-menu #menu-new")).toBeNull(); // More stays short
    expect(document.querySelector("#sessions-page .sessions-head #btn-new-session")).not.toBeNull();
  });

  it("shows its tabs, the athman only where there are some, and a choice calls back with its place", async () => {
    const idx = await warshIndex();
    const { renderIndex } = await import("../src/mushaf-index");
    const chosen = vi.fn();
    const root = document.getElementById("index-page")!;
    renderIndex(root, idx, chosen);
    const tabs = [...root.querySelectorAll<HTMLButtonElement>("[data-tab]")];
    expect(tabs.map((t) => t.dataset.tab)).toEqual(["surahs", "juz", "athman"]);
    expect(tabs.every((t) => !t.hidden)).toBe(true);
    expect(root.querySelectorAll("[data-index-entry]").length).toBe(114); // the surahs first
    tabs[1].click();
    expect(root.querySelectorAll("[data-index-entry]").length).toBe(30);
    tabs[2].click();
    expect(root.querySelectorAll("[data-index-entry]").length).toBe(idx.athman!.reduce((n, g) => n + g.entries.length, 0));
    root.querySelector<HTMLButtonElement>("[data-index-entry]")!.click();
    expect(chosen).toHaveBeenCalledWith(idx.athman![0].entries[0]);

    renderIndex(root, { ...idx, athman: null }, chosen);
    expect(root.querySelector<HTMLButtonElement>('[data-tab="athman"]')!.hidden).toBe(true);
  });
});

describe("the index, as the reader shows it (the user's request, 2026-12-14)", () => {
  it("knows each surah's juz' and its number of ayahs", async () => {
    const idx = await warshIndex();
    expect(idx.surahs[2]).toMatchObject({ surah: 3, juz: 3, ayahs: 200 });
    expect(idx.surahs[1].juz).toBe(1);
  });

  it("groups the surahs under their juz', finds them by name, and marks the one being read", async () => {
    const idx = await warshIndex();
    const { renderIndex } = await import("../src/mushaf-index");
    const root = document.getElementById("index-page")!;
    renderIndex(root, idx, vi.fn(), "surahs", 50);
    const heads = [...root.querySelectorAll(".index-group")];
    expect(heads.length).toBe(new Set(idx.surahs.map((e) => e.juz)).size);
    expect(root.querySelectorAll("[data-index-entry]").length).toBe(114);
    const current = root.querySelector<HTMLElement>('[data-index-entry][aria-current="true"]')!;
    expect(current.dataset.surah).toBe("3"); // page 50 is Al Imran's
    const search = root.querySelector<HTMLInputElement>(".index-search")!;
    search.value = "عمران";
    search.dispatchEvent(new Event("input"));
    expect(root.querySelectorAll("[data-index-entry]").length).toBe(1);
  });
});

describe("the reading tab (the user's request, 2026-12-13)", () => {
  const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
  it("goes to reading mode, and is the current tab there", () => {
    expect(main).toMatch(/\$\("tab-reading"\)\.addEventListener\("click", \(\) => \{ closeMenu\(\); goHome\(\); \}\);/);
    expect(main).toMatch(/for \(const t of \["reading", "sessions", "more"\]\)/);
  });
});
