import { describe, expect, it } from "vitest";
import { PALETTES, setPageStyle, wordInk, type Lights, type Word } from "../src/tilawa-demo/mushaf/page";

const lights = (over: Partial<Lights> = {}): Lights => ({ said: new Set(), marks: new Set(), pasts: new Set(), warns: new Set(), pastWarns: new Set(), lits: new Set(), current: null, from: null, since: 0, glows: new Map(), hover: null, hidden: false, revealed: new Set(), ...over });
const word: Word = { k: "37:3:1", a: "37:3", text: "ذكرا", x0: 0, x1: 10, y: 0, end: false };

describe("the reader's words (the user, 2026-12-15: a take that ended keeps its band, its words go back to the page's ink)", () => {
  it("are green while recited; once the take ended, its ayahs' words are in the page's ink (the band shows them)", () => {
    setPageStyle({ bare: true, dark: true, h: 2000 });
    expect(wordInk(lights(), word)).toBe(PALETTES.dark.INK);
    expect(wordInk(lights({ lits: new Set(["37:3"]) }), word)).toBe(PALETTES.dark.INK);
    expect(wordInk(lights({ said: new Set(["37:3:1"]) }), word)).toBe(PALETTES.dark.COBALT);
    expect(wordInk(lights({ current: "37:3:1" }), word)).toBe(PALETTES.dark.COBALT);
  });
});

describe("the 1405 print page by page (the user's request, 2026-12-14)", () => {
  it("writes a page's words by their glyph codes in the page's font, measured in it; without codes, in the text's font", async () => {
    const { vi } = await import("vitest");
    vi.resetModules();
    const fonts: string[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function () {
      const c = { font: "", measureText: (t: string) => { fonts.push(c.font); return { width: t.length * 40 }; } };
      return c as unknown as CanvasRenderingContext2D;
    });
    const page = await import("../src/tilawa-demo/mushaf/page");
    const ayah = { surah: 2, ayah: 6, index: 12, words: ["إِنَّ", "ٱلَّذِينَ"], name: "البقرة" };
    const lay = page.layoutPage(3, [{ ...ayah, glyphs: ["ﭑ", "ﭒ", "ﭓ"], glyphFont: "QCF_P003" }], ["", ""]);
    expect(lay.wf).toBe('"QCF_P003"');
    expect([...lay.words.values()].map((w) => w.text)).toEqual(["ﭑ", "ﭒ", "ﭓ"]); // the end's code last
    expect(fonts.some((f) => f.includes("QCF_P003"))).toBe(true);
    const plain = page.layoutPage(3, [{ ...ayah, glyphs: ["ﭑ"], glyphFont: "QCF_P003" }], ["", ""]); // codes that don't match
    expect(plain.wf).toBe(page.FONT);
    vi.restoreAllMocks();
  });
});

describe("the reader's page (the user's report, 2026-12-14: page 20's last line ran into the page number)", () => {
  it("leaves the last line's marks room above the page's bottom edge", async () => {
    const page = await import("../src/tilawa-demo/mushaf/page");
    page.setPageStyle({ bare: true, dark: true, h: 2000 });
    const lay = page.layoutPage(20, null, ["", ""]);
    const last = lay.lines[lay.lines.length - 1];
    expect(lay.h - last.y).toBeGreaterThanOrEqual(1.4 * lay.f);
  });
});

describe("the 1405 print's fallback (review, 2026-12-14)", () => {
  it("writes what has no glyph codes (the basmala, a page whose font failed) as the King Fahd font needs", async () => {
    const page = await import("../src/tilawa-demo/mushaf/page");
    page.setFont("qcf1");
    expect(page.shape("۟")).toBe("۠");
    page.setFont("amiri");
    expect(page.shape("۟")).toBe("۟");
  });
});

describe("the reader's height on a home-screen app (the user's report, 2026-12-14: right only after a drag)", () => {
  it("is the screen's own height, in the orientation shown (iOS keeps the screen's size portrait)", async () => {
    const { screenHeight } = await import("../src/tilawa-demo/reader");
    expect(screenHeight(430, 932, false)).toBe(932);
    expect(screenHeight(430, 932, true)).toBe(430);
    expect(screenHeight(932, 430, false)).toBe(932);
  });
});

describe("the screen's height is forced only for iOS's own glitch (review, 2026-12-14)", () => {
  it("on an iPhone home-screen app one status bar short; never in a browser tab, an Android app or a smaller window", async () => {
    const { forcedHeight } = await import("../src/tilawa-demo/reader");
    expect(forcedHeight(true, 430, 932, false, 873)).toBe(932); // iPhone app, opened 59 px short
    expect(forcedHeight(true, 430, 932, false, 932)).toBeNull(); // already right
    expect(forcedHeight(false, 412, 915, false, 843)).toBeNull(); // Android app: its bars are real
    expect(forcedHeight(true, 1024, 1366, false, 900)).toBeNull(); // an iPad window
  });
});

describe("the reader's light mode (the user's report, 2026-12-15)", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
  it("lets a switch that is on show its gold (the track's colour is for one that is off)", () => {
    expect(css).toMatch(/:root\[data-theme="light"\] body\.reader-ui \.switch input:not\(:checked\)/);
    expect(css).not.toMatch(/:root\[data-theme="light"\] body\.reader-ui \.switch input \{/);
  });
  it("turns the eraser red once tapped, over the reader's own button look", () => {
    expect(css).toMatch(/body\.reader-ui \.erase-btn\[data-armed\] \{[^}]*#b3261e/);
  });
  it("marks a right-hand page (odd) at its right edge and a left-hand one at its left", () => {
    expect(css).toMatch(/\.reader-page\[data-side="right"\]::after/);
    expect(css).toMatch(/\.reader-page\[data-side="left"\]::after/);
    expect(readFileSync("src/tilawa-demo/reader.ts", "utf8")).toMatch(/s\.dataset\.side = p % 2 \? "right" : "left"/);
  });
});

describe("the green under what was read, softer on the reader (the user's yes, 2026-12-15)", () => {
  it("is lighter on the reader's pages than in the book", async () => {
    const page = await import("../src/tilawa-demo/mushaf/page");
    page.setPageStyle({ bare: true, dark: false, h: 2000 });
    expect(page.litMarker()).toBe(0.08);
    expect(page.litTint()).toBe("11, 107, 82");
    page.setPageStyle({ bare: true, dark: true, h: 2000 }); // on black: the dark palette's lighter green (review)
    expect(page.litTint()).toBe("52, 185, 143");
    expect(page.litMarker()).toBe(0.14);
    page.setPageStyle({ bare: false, dark: false, h: 1414 });
    expect(page.litMarker()).toBe(0.15);
  });
});

describe("the reader's polish pass (the user's yes, 2026-12-15)", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
  it("draws the paused microphone as an outline and the menus with hairlines between rows", () => {
    expect(css).toMatch(/\[data-view="paused"\] \.live-mic \{[^}]*background: none/);
    expect(css).toMatch(/\.check-menu \.switch \+ \.switch \{ border-top: 1px solid var\(--hairline\)/);
  });
});
