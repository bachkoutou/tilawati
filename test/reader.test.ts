import { describe, expect, it } from "vitest";
import { PALETTES, setPageStyle, wordInk, type Lights, type Word } from "../src/tilawa-demo/mushaf/page";

const lights = (over: Partial<Lights> = {}): Lights => ({ said: new Set(), marks: new Set(), pasts: new Set(), warns: new Set(), pastWarns: new Set(), lits: new Set(), current: null, from: null, since: 0, glows: new Map(), hover: null, hidden: false, revealed: new Set(), ...over });
const word: Word = { k: "37:3:1", a: "37:3", text: "ذكرا", x0: 0, x1: 10, y: 0, end: false };

describe("the reader's words (the user, 2026-12-14: the green of what was read stays)", () => {
  it("are green once recited, the ayahs of a take that ended included; the others in the page's ink", () => {
    setPageStyle({ bare: true, dark: true, h: 2000 });
    expect(wordInk(lights(), word)).toBe(PALETTES.dark.INK);
    expect(wordInk(lights({ lits: new Set(["37:3"]) }), word)).toBe(PALETTES.dark.COBALT);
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

describe("what was read, on the reader (the user, 2026-12-15: the words green, no band behind them)", () => {
  it("has no green band on the reader's pages, light or dark; the book keeps its band", async () => {
    const page = await import("../src/tilawa-demo/mushaf/page");
    page.setPageStyle({ bare: true, dark: false, h: 2000 });
    expect(page.litMarker()).toBe(0);
    page.setPageStyle({ bare: true, dark: true, h: 2000 });
    expect(page.litMarker()).toBe(0);
    page.setPageStyle({ bare: false, dark: false, h: 1414 });
    expect(page.litMarker()).toBe(0.15);
    expect(page.litTint()).toBe("11, 107, 82");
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

describe("the reader's messages stay off the page (the user's report, 2026-12-16: «توقّف عند الخطأ» covered the mushaf)", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
  const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
  it("shows them on one line in the page's top row (no Quran text there) while the bars are hidden", () => {
    expect(css).toMatch(/body\.reader-ui\.hero-mushaf \.verse-wrap \{[^}]*top: env\(safe-area-inset-top\);[^}]*height: 30px;/); // the mushaf only: ?hero=field keeps its live verse (review 4)
    const hint = css.match(/body\.reader-ui \.hint \{[^}]*\}/)![0];
    expect(hint).toMatch(/white-space: nowrap;/); // two lines would reach the first line of text (review 2)
  });
  it("shrinks a long one to fit that line rather than cut it (review 2: the word to go back to comes last)", () => {
    expect(main).toMatch(/function fitHint\(\)/);
    expect(main).toMatch(/new MutationObserver\(fitHint\)/);
    expect(main).toMatch(/px > 10\)/); // review 3: room for the longest on a 360px phone
    expect(main).toMatch(/document\.fonts\?\.ready\.then\(fitHint\)/); // refitted once the fonts arrive
    expect(main).toMatch(/fit\.observe\(document\.body, \{ attributes: true, attributeFilter: \["class", "data-view"\] \}\)/); // the bars toggled: the dot comes and goes
    expect(main).toMatch(/fit\.observe\(document\.body, \{ attributes: true, attributeFilter: \["class", "data-view"\] \}\)/);
  });
  it("with the bars shown, sits above the player, by the buttons that answer it, leaving the top bar whole (review 2)", () => {
    expect(css).toMatch(/body\.reader-ui\.hero-mushaf:not\(\.chrome-off\) \.verse-wrap \{[^}]*top: auto;[^}]*bottom: calc\(max\(10px, env\(safe-area-inset-bottom\)\) \+ 92px\);/);
    expect(css).not.toMatch(/z-index: 7;/);
    expect(css).toMatch(/body\.reader-ui:not\(\.chrome-off\):has\(#notes-wrap:not\(\[hidden\]\)\) \.verse-wrap \{ display: none; \}/); // the list open says the same (review 4)
  });
  it("hides once paused, and carries the microphone's dot it covers (review)", () => {
    expect(css).toMatch(/body\.reader-ui\[data-view="paused"\] \.verse-wrap \{ display: none; \}/);
    expect(css).toMatch(/body\.reader-ui\.chrome-off\[data-view="listening"\] \.hint::before \{[^}]*background: #e5484d;[^}]*animation: live/);
  });
});

describe("the reader to the screen's edges (the user's request, 2026-12-15, after al-Mushaf al-Dhahabi)", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
  it("gives the page the screen down to the home bar: the page number sits in the home bar's band, at the page's outer corner", () => {
    expect(css).toMatch(/grid-template-rows: 30px minmax\(0, 1fr\) max\(30px, env\(safe-area-inset-bottom\)\)/);
    expect(css).toMatch(/\.reader-num \{[^}]*position: absolute/);
    expect(css).toMatch(/\.reader-page\[data-side="right"\] \.reader-num \{[^}]*right:/);
    expect(css).toMatch(/\.reader-page\[data-side="left"\] \.reader-num \{[^}]*left:/);
  });
  it("draws the side lines in the page's gold, brighter in dark mode, darker in light", () => {
    const light = css.match(/\.reader-page \{ position: relative; --edge: ([^;]+);/)?.[1] ?? "";
    const dark = css.match(/:root\[data-theme="dark"\] \.reader-page \{ --edge: ([^;]+);/)?.[1] ?? "";
    expect(light).toMatch(/166 122 34 \/ 0\.(5|6|7)/); // --page-gold, light
    expect(dark).toMatch(/201 162 79 \/ 0\.(7|8|9)/); // --page-gold, dark
  });
});

describe("the reader holds still under the finger (the user's report, 2026-12-15: a drag down moved the bars, a black band showed)", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
  it("doesn't let the document scroll or bounce: only the pages slide, and the sheets over them scroll on their own", () => {
    expect(css).toMatch(/html:has\(body\.reader-ui\), body\.reader-ui \{[^}]*height: 100%;[^}]*overflow: hidden;[^}]*overscroll-behavior: none;/);
    expect(css).toMatch(/\.reader-track \{[^}]*touch-action: pan-x pinch-zoom;/); // review: a pinch still enlarges the text
  });
});

describe("the page number above what iOS leaves undrawn (the user's report, 2026-12-15: no page number at the bottom)", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
  const ts = readFileSync("src/tilawa-demo/reader.ts", "utf8");
  it("on a home-screen app iOS draws one status bar short, the bottom row and the page number rise by what it leaves out", () => {
    expect(ts).toMatch(/setProperty\("--screen-short", `\$\{h - innerHeight\}px`\)/);
    expect(css).toMatch(/:root\.screen-fit \.reader-page \{[^}]*grid-template-rows: 30px minmax\(0, 1fr\) calc\(var\(--screen-short\) \+ 30px\)/);
    expect(css).toMatch(/:root\.screen-fit \.reader-num \{ bottom: calc\(var\(--screen-short\) \+ 3px\); \}/);
  });
});

describe("the first frame is already the reader (the user, 2026-12-15: the app opens on the old green, then turns)", async () => {
  const { readFileSync } = await import("node:fs");
  const html = readFileSync("index.html", "utf8");
  const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
  /** Runs the inline boot script `id` as the browser would, before the app's code: what it set on <html> and <body>. */
  function boot(id: string, { search = "", theme, dark = false }: { search?: string; theme?: string; dark?: boolean }) {
    const src = html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))?.[1];
    expect(src, id).toBeTruthy();
    const classes = new Set<string>();
    const root = { dataset: {} as Record<string, string> };
    const document = { documentElement: root, body: { classList: { add: (...c: string[]) => c.forEach((x) => classes.add(x)) } } };
    const localStorage = { getItem: () => (theme ? JSON.stringify({ theme }) : null) };
    const matchMedia = (q: string) => ({ matches: dark && q.includes("dark") });
    new Function("document", "localStorage", "matchMedia", "location", src!)(document, localStorage, matchMedia, { search });
    return { classes, theme: root.dataset.theme };
  }
  it("puts on the reader's look and its theme before the first paint, as main.ts does; ?book keeps the book", () => {
    expect(html.indexOf('<script id="reader-boot">')).toBeLessThan(html.indexOf('<div id="app">'));
    expect(boot("reader-boot", {}).classes).toEqual(new Set(["reader-ui", "chrome-off"]));
    expect(boot("reader-boot", { search: "?book" }).classes.size).toBe(0);
    expect(boot("theme-boot", {}).theme).toBe("light");
    expect(boot("theme-boot", { dark: true }).theme).toBe("dark");
    expect(boot("theme-boot", { theme: "light", dark: true }).theme).toBe("light");
    expect(boot("theme-boot", { theme: "dark" }).theme).toBe("dark");
  });
  it("opens on the page's colour, not green: the launch screen and the browser's bar", () => {
    expect(manifest.background_color).toBe("#fcfaf4");
    expect(manifest.theme_color).toBe("#fcfaf4");
    expect(html).toMatch(/<meta name="theme-color" content="#fcfaf4" media="\(prefers-color-scheme: light\)" \/>/);
    expect(html).toMatch(/<meta name="theme-color" content="#000000" media="\(prefers-color-scheme: dark\)" \/>/);
    expect(html).not.toMatch(/#17795f/);
  });
});

describe("the release review (2026-12-16): the screen's size and the native app", async () => {
  const { readFileSync } = await import("node:fs");
  const reader = readFileSync("src/tilawa-demo/reader.ts", "utf8");
  it("lays the page out again when iOS stops drawing short (the track's own size may not change)", () => {
    expect(reader).toMatch(/fitScreen\(\(\) => \{ clearTimeout\(resized\); resized = window\.setTimeout\(layout, 50\); \}\)/);
  });
  it("the iPhone app's WebView opens on the reader's page colour, never the old green", () => {
    const cap = readFileSync("capacitor.config.ts", "utf8");
    expect(cap).not.toMatch(/06332a/);
    expect(cap.match(/backgroundColor: "#fcfaf4"/g)?.length).toBe(2);
  });
});
