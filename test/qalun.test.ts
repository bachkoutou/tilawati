// The Qalun mushaf (Abu Nashit, from al-Shatibiyya; experimental, chosen in the app: src/riwayah.ts): Qalun's files,
// qalun/data/ (riwayat's tools/tilawati_files.py --mushaf=qaloon), served under /qalun/. It shares with Warsh what
// comes from the KFGQPC text: the font, the Madani numbering of al-Fatiha, no harakat warnings.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const data = (f: string) => JSON.parse(readFileSync(path.join(__dirname, "../qalun/data", f), "utf8"));
const html = readFileSync("index.html", "utf8");

async function qalun<T>(mod: string): Promise<T> {
  localStorage.setItem("tilawati-riwayah", "qalun");
  vi.resetModules();
  return (await import(mod)) as T;
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("the Qalun mushaf", () => {
  it("is a choice of its own, read from /qalun/; not Warsh", async () => {
    const r = await qalun<typeof import("../src/riwayah")>("../src/riwayah");
    expect(r.RIWAYAH).toBe("qalun");
    expect(r.WARSH).toBe(false);
    expect(r.KFGQPC).toBe(true);
    expect(r.dataUrl("/quran.json")).toBe("/qalun/quran.json");
  });

  it("the pages worker takes it from its name", async () => {
    vi.stubGlobal("localStorage", undefined);
    vi.stubGlobal("name", "qalun");
    vi.resetModules();
    expect((await import("../src/riwayah")).RIWAYAH).toBe("qalun");
  });

  it("shows as many words per ayah as its reference has, and has no merged words", async () => {
    const { indexQuran } = await import("../src/tilawa-demo/lib/quran-words");
    const text = indexQuran(data("quran.json"));
    const ref = data("reference-qalun.json") as { ayahs: { s: number; a: number; w: string[] }[] };
    expect(text.size).toBe(ref.ayahs.length);
    for (const a of ref.ayahs) expect(text.get(`${a.s}:${a.a}`)?.words, `${a.s}:${a.a}`).toEqual(a.w);
    const { displayIndex } = await qalun<typeof import("../src/tilawa-demo/lib/quran-words")>("../src/tilawa-demo/lib/quran-words");
    expect(displayIndex(2, 181, 5)).toBe(4);
  });

  it("is drawn in the King Fahd Complex's Qalun font, with the KFGQPC basmala", async () => {
    const page = await qalun<typeof import("../src/tilawa-demo/mushaf/page")>("../src/tilawa-demo/mushaf/page");
    expect(page.FONT).toBe('"KFGQPC Qaloon"');
    expect(page.FONT_FILE).toBe("/qalun/fonts/kfgqpc-qaloon-10.woff2");
    expect(readFileSync(path.join(__dirname, "../qalun/data/fonts/kfgqpc-qaloon-10.woff2")).length).toBeGreaterThan(80_000);
    expect(page.BASMALA).toBe(data("quran.json")[0].text_uthmani);
  });

  it("numbers al-Fatiha as the Madani mushaf, and keeps the harakat warnings off", async () => {
    const { shownAyah } = await qalun<typeof import("../src/riwayah")>("../src/riwayah");
    expect([1, 2, 8].map((a) => shownAyah(1, a))).toEqual([0, 1, 7]);
    const { loadSettings, saveSettings } = await qalun<typeof import("../src/settings")>("../src/settings");
    saveSettings({ ...loadSettings(), harakat: true });
    expect(loadSettings().harakat).toBe(false);
  });

  it("keeps a Hafs reader's harakat choice when a setting is saved on Qalun (off only while on Qalun)", async () => {
    localStorage.setItem("tilawati-settings", JSON.stringify({ harakat: true, v: 2 }));
    const q = await qalun<typeof import("../src/settings")>("../src/settings");
    expect(q.loadSettings().harakat).toBe(false);
    q.saveSettings({ ...q.loadSettings(), beepOn: false });
    localStorage.setItem("tilawati-riwayah", "hafs");
    vi.resetModules();
    const h = (await import("../src/settings")).loadSettings();
    expect([h.harakat, h.beepOn]).toEqual([true, false]);
  });

  it("numbers al-Fatiha as its mushaf wherever a number is shown: places, ranges, mistakes", async () => {
    const { ayahNumber } = await qalun<typeof import("../src/riwayah")>("../src/riwayah");
    expect([ayahNumber(1, 1), ayahNumber(1, 2), ayahNumber(1, 8), ayahNumber(2, 8)]).toEqual([1, 1, 7, 8]);
    const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
    expect(main).not.toMatch(/\$\("place"\)\.textContent = `\$\{surahLabel\(ayah, ayah\.surah\)\} \$\{key\}`/);
    expect(main).toMatch(/runLabel: \(r\) => [^\n]*ayahNumber\(r\.surah, r\.from\)/);
    const { renderSessions } = await qalun<typeof import("../src/sessions-ui")>("../src/sessions-ui");
    const s = await import("../src/sessions");
    s.putSession(s.applySitting(s.newSession(1), { ayahs: [{ surah: 1, ayah: 8 }], mistakes: [{ errorClass: "omitted_word", location: { surah: 1, ayah: 8, word: 2 } }], last: null, seconds: 5 }, 2));
    const root = document.createElement("ol");
    renderSessions(root, { runLabel: () => "", wordText: () => "w", mistakeLabel: (c) => c, onResume: () => {}, onReview: () => {}, onErase: () => {} });
    expect(root.querySelector(".session-mistake")!.textContent).toMatch(/(1|١):(7|٧) /);
  });

  it("once chosen, fetches all its files, so the service worker keeps them and it recites offline", async () => {
    const { keepForOffline } = await qalun<typeof import("../src/riwayah")>("../src/riwayah");
    const fetched: string[] = [];
    await keepForOffline((u) => (fetched.push(String(u)), Promise.resolve(new Response(""))));
    expect(fetched.sort()).toEqual(["/qalun/field.json", "/qalun/fonts/kfgqpc-qaloon-10.woff2", "/qalun/mushaf.json", "/qalun/phonemes.txt", "/qalun/quran-text.txt", "/qalun/quran.json", "/qalun/reference-qalun.json", "/warsh/fonts/scheherazade-new-regular.woff2"]);
    for (const f of fetched.filter((f) => f.startsWith("/qalun/"))) expect(existsSync(path.join(__dirname, "../qalun/data", f.slice(7))) || f.endsWith("phonemes.txt"), f).toBe(true);
    localStorage.setItem("tilawati-riwayah", "hafs");
    vi.resetModules();
    const none: string[] = [];
    await (await import("../src/riwayah")).keepForOffline((u) => (none.push(String(u)), Promise.resolve(new Response(""))));
    expect(none).toEqual([]); // Hafs's are kept at install
  });

  it("plays its example in Qalun's text", async () => {
    const { PASSAGES } = await qalun<typeof import("../src/tilawa-demo/example")>("../src/tilawa-demo/example");
    const verses = new Map((data("quran.json") as { surah: number; ayah: number; text_uthmani: string }[]).map((v) => [`${v.surah}:${v.ayah}`, v.text_uthmani]));
    expect(PASSAGES.find((p) => p.surah === 94)!.ayahs[1].startsWith("إ")).toBe(true); // 94:6: Qalun keeps the hamza
    for (const p of PASSAGES) p.ayahs.forEach((t, i) => expect(verses.get(`${p.surah}:${p.from + i}`)?.endsWith(t), `${p.surah}:${p.from + i}`).toBe(true));
  });

  it("keeps its own sessions", async () => {
    const s = await qalun<typeof import("../src/sessions")>("../src/sessions");
    s.putSession({ ...s.newSession(1), id: "q" });
    expect(s.loadSessions().map((x) => x.id)).toEqual(["q"]);
    localStorage.setItem("tilawati-riwayah", "warsh");
    vi.resetModules();
    expect((await import("../src/sessions")).loadSessions()).toEqual([]);
  });

  it("is offered in Settings and the welcome, marked experimental", () => {
    expect(html).toMatch(/<input type="radio" name="riwayah" value="qalun"/);
    expect(html).toMatch(/<button class="welcome-card mushaf-card" type="button" data-value="qalun"[^>]*>\s*<span class="card-badge" data-i18n="experimental">تجريبي</);
    expect(html).toMatch(/data-i18n="riwayah-qalun">رواية قالون عن نافع من طريق أبي نشيط \(تجريبي\)</);
  });

  it("shows its line and its credits", async () => {
    document.documentElement.innerHTML = html.slice(html.indexOf("<head"), html.lastIndexOf("</html>")).replace(/<script[\s\S]*?<\/script>/g, "");
    (await qalun<typeof import("../src/riwayah")>("../src/riwayah")).markPage(document);
    const shown = [...document.querySelectorAll<HTMLElement>("[data-only]")].filter((e) => !e.hidden).map((e) => e.textContent!).join(" ");
    expect(shown).toContain("برواية قالون عن نافع من طريق أبي نشيط");
    expect(shown).toContain("نص رواية قالون");
    expect(shown).not.toContain("من طريق الأزرق");
  });
});
