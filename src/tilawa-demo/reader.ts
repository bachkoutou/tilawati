/**
 * Experiment (the user's request, 2026-12-14): the reader. The mushaf as the Madinah mushaf apps show it: one page
 * filling the screen, the text edge to edge, light or dark, and the pages sliding sideways under the finger (the
 * browser's own scrolling, snapped page by page: smooth on a phone, no page turning). The same Mushaf as the book
 * (mushaf.ts): the app recites on it unchanged. A tap on the page calls onTap (the app shows or hides its bars).
 *
 * Pages are set and drawn by the book's worker and page.ts, in the bare style (setPageStyle): only the pages around
 * the one in view have a canvas.
 */

import "./reader.css";
import { AR, t } from "./i18n";
import { ayahKey, splitDisplayWords, type QuranText } from "./lib/quran-words";
import { arabicDigits, BASMALA, endMark, FONT, fontId, fontReady, inkPage, layoutPage, PageArt, pageStyle, PW, registerFont, setPageStyle, shape, type Ayah, type Lights } from "./mushaf/page";
import { createVerseStrip } from "./verses";
import { passed, type At } from "../hifz";
import { dataUrl, forFont, RIWAYAH } from "../riwayah";
import { fontFor, pageFont, storedFont } from "../quran-font";
import type { Mushaf } from "./mushaf";
import type { PageRequest } from "./mushaf/pages.worker";

type Data = { pages: number[]; juz: number[]; lines?: number[][]; verses: Record<string, string> };
type Meta = { names: string[]; namesAr: string[]; ayahs: number[] };

export interface Reader extends Mushaf {
  /** A tap on the page (not a slide): the app shows or hides its bars. */
  onTap: (() => void) | null;
  /** The theme changed (light or dark): pages are drawn again. */
  restyle(dark: boolean): void;
  /** The page in view. */
  readonly current: number;
  /** Goes to a page (1-based). */
  go(page: number): void;
  /** A page's first ayah (mushaf order). */
  firstOf(page: number): number;
  /** The page the app last put in view (not the reader's own swipes). */
  readonly placed: number;
  /** The sideways view needs the full text (its words): the app loads it and calls setText. */
  wantText: (() => void) | null;
}

const PAGES = 604;
/** A phone held sideways (not a tablet or a computer): the verses in big letters instead of the page (verses.ts). */
export const SIDEWAYS = "(orientation: landscape) and (max-height: 500px)";
/** Pages kept drawn: the one in view and two on each side. */
const AROUND = 2;
/** How long the page's last word is current before the page turns: time to say it (as the book). */
const TURN_DELAY = 750;


/** A home-screen app's height: the screen's own, in the orientation shown (iOS keeps screen.width/height portrait).
 * iOS can open such an app reporting a viewport one status bar short, until the page is dragged (the user's report,
 * 2026-12-14): the reader takes the screen's height instead. */
export const screenHeight = (w: number, h: number, landscape: boolean): number => (landscape ? Math.min(w, h) : Math.max(w, h));
/** The height to force, or null: only an iPhone home-screen app (navigator.standalone is iOS's own) shown less than a
 * status bar short of its screen; an Android app's bars and an iPad's windows are real. */
export function forcedHeight(iosApp: boolean, sw: number, sh: number, landscape: boolean, inner: number): number | null {
  const h = screenHeight(sw, sh, landscape), short = h - inner;
  return iosApp && short > 0 && short <= 80 ? h : null;
}
function fitScreen(refit: () => void) {
  const iosApp = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!iosApp) return;
  document.documentElement.classList.add("ios-app");
  const set = () => {
    const h = forcedHeight(iosApp, screen.width, screen.height, matchMedia("(orientation: landscape)").matches, innerHeight);
    document.documentElement.classList.toggle("screen-fit", h !== null);
    if (h !== null) document.documentElement.style.setProperty("--screen-h", `${h}px`);
    // What iOS leaves undrawn at the bottom (fixed content past its short viewport, iOS 26): the page number rises above it.
    if (h !== null) document.documentElement.style.setProperty("--screen-short", `${h - innerHeight}px`);
  };
  set();
  // The page is laid out again: the bottom row's height follows --screen-short, the track's own size may not change.
  addEventListener("resize", () => { set(); refit(); });
}

export async function createReader(stage: HTMLElement, dark: boolean): Promise<Reader> {
  registerFont();
  fitScreen(() => { clearTimeout(resized); resized = window.setTimeout(layout, 50); });
  const root = document.createElement("div");
  root.className = "reader";
  const track = document.createElement("div");
  track.className = "reader-track";
  track.dir = "rtl"; // the next page is to the left
  track.tabIndex = 0;
  root.append(track);
  // The 1405 print, page by page: each word's glyph code in its page's font (public/qcf/).
  const printed = fontFor(storedFont(), RIWAYAH).perPage;
  const [data, meta, glyphs] = await Promise.all([
    fetch(dataUrl("/mushaf.json")).then((r) => r.json() as Promise<Data>),
    fetch(dataUrl("/field.json")).then((r) => r.json() as Promise<Meta>),
    printed ? fetch("/qcf/v1-codes.json").then((r) => (r.ok ? (r.json() as Promise<Record<string, string[]>>) : null)).catch(() => null) : Promise.resolve(null), // not served (the app's page instead): the King Fahd font
    document.fonts.load(`100px ${FONT}`, "بسم").catch(() => {}).then(() => fontReady(800)),
  ]);
  stage.append(root);
  const names = AR ? meta.namesAr : meta.names;

  // ------------------------------------------------------------------------------------------- The text (as the book)
  const surahStart: number[] = [], surahOf: number[] = [];
  meta.ayahs.forEach((n, s) => { surahStart.push(surahOf.length); for (let a = 0; a < n; a++) surahOf.push(s); });
  const total = surahOf.length;
  const pageStart = [...data.pages, total];
  const lastAtOrBefore = (xs: number[], i: number) => { let lo = 0, hi = xs.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; xs[m] <= i ? (lo = m) : (hi = m - 1); } return lo; };
  const pageOf = (i: number) => lastAtOrBefore(data.pages, i) + 1;
  const index = (s: number, a: number) => Math.min(total - 1, (surahStart[s - 1] ?? 0) + a - 1);
  const ref = (i: number) => [surahOf[i] + 1, i - surahStart[surahOf[i]] + 1] as const;
  const wordsIn = (i: number) => { const [s, a] = ref(i); return full?.get(`${s}:${a}`)?.words.length ?? 0; };
  let full: QuranText | null = null;
  let lines: string[] | null = null;
  const split: (string[] | undefined)[] = [];
  const wordsOf = (i: number): string[] | null => {
    const [s, a] = ref(i);
    if (full) return full.get(ayahKey(s, a))?.words ?? null;
    if (split[i]) return split[i];
    const text = lines?.[i] ?? data.verses[`${s}:${a}`];
    return text ? (split[i] = splitDisplayWords(text, s, a)) : null;
  };
  const plain = new Set<number>(); // the 1405 print: pages whose font didn't load on this thread, drawn without codes
  const ayahsOf = (p: number): Ayah[] | null => {
    const out: Ayah[] = [];
    for (let i = pageStart[p - 1]; i < pageStart[p]; i++) {
      const words = wordsOf(i);
      if (!words) return null;
      const [surah, ayah] = ref(i);
      const g = plain.has(p) ? undefined : glyphs?.[`${surah}:${ayah}`]; // without a worker (no page fonts there), or a page whose font failed here: the text's font
      out.push({ surah, ayah, index: i, words, name: meta.namesAr[surah - 1], ...(g && worker ? { glyphs: g, glyphFont: pageFont(p).family } : {}) });
    }
    return out;
  };
  const nextOf = (p: number) => meta.namesAr[surahOf[pageStart[p] - 1] + 1] ?? "";
  const juzOf = (p: number) => lastAtOrBefore(data.juz, pageStart[p - 1]) + 1;
  const surahName = (p: number) => meta.namesAr[surahOf[pageStart[p - 1]]];
  const headOf = (p: number): [string, string] => [`سورة ${surahName(p)}`, `الجزء ${arabicDigits(juzOf(p))}`];

  // ------------------------------------------------------------------------------------------- Slides
  const slides: HTMLElement[] = [];
  for (let p = 1; p <= PAGES; p++) {
    const s = document.createElement("div");
    s.className = "reader-page";
    s.dataset.page = String(p);
    s.dataset.side = p % 2 ? "right" : "left"; // the open mushaf: odd pages on the right
    const head = document.createElement("div");
    head.className = "reader-head";
    head.setAttribute("aria-hidden", "true");
    head.innerHTML = `<span class="reader-surah"></span><span class="reader-juz"></span>`;
    const num = document.createElement("span");
    num.className = "reader-num";
    num.setAttribute("aria-hidden", "true");
    num.textContent = AR ? arabicDigits(p) : String(p);
    s.append(head, num);
    slides.push(s);
  }
  track.append(...slides);
  const labelHead = (p: number) => {
    const head = slides[p - 1].querySelector(".reader-head")!;
    head.querySelector(".reader-surah")!.textContent = surahName(p);
    head.querySelector(".reader-juz")!.textContent = `الجزء ${arabicDigits(juzOf(p))}`;
  };

  // ------------------------------------------------------------------------------------------- Pages (as the book)
  const lights: Lights = { said: new Set(), marks: new Set(), pasts: new Set(), warns: new Set(), pastWarns: new Set(), lits: new Set(), current: null, from: null, since: 0, glows: new Map(), hover: null, hidden: false, revealed: new Set() };
  let followedAt: At | null = null;
  let version = 0;
  type Shown = { art: PageArt; canvas: HTMLCanvasElement; drawn: number; moving: boolean };
  const arts = new Map<number, PageArt>();
  const shown = new Map<number, Shown>();
  let scale = 1;
  let generation = 0;
  const asked = new Set<number>();
  const style = () => ({ ...pageStyle() });

  let worker: Worker | null = null;
  try {
    worker = RIWAYAH === "warsh"
      ? new Worker(new URL("./mushaf/pages.worker.ts", import.meta.url), { type: "module", name: "warsh" })
      : RIWAYAH === "qalun"
        ? new Worker(new URL("./mushaf/pages.worker.ts", import.meta.url), { type: "module", name: "qalun" })
        : new Worker(new URL("./mushaf/pages.worker.ts", import.meta.url), { type: "module", name: "hafs" });
  } catch { worker = null; }
  if (worker) worker.onmessage = (e: MessageEvent) => {
    const r = e.data as { id: number; unsupported?: boolean; lay: PageArt["lay"]; inked: ImageBitmap; base: ImageBitmap | null };
    if (r.unsupported) { worker?.terminate(); worker = null; asked.clear(); return wake(); }
    const p = r.lay.page;
    if (r.id !== generation || arts.has(p) || (plain.has(p) && r.lay.wf.includes("QCF_P"))) { r.inked.close(); r.base?.close(); if (plain.has(p)) { asked.delete(p); wake(); } return; }
    asked.delete(p);
    arts.set(p, new PageArt(r.lay, scale, r.base ?? r.inked, r.inked));
    if (r.lay.wf.includes("QCF_P")) mainFont(p);
    wake();
  };
  /** The 1405 print: a page's font on this thread too, where what a take lights is redrawn (until then, it isn't). */
  const mainFonts = new Map<number, boolean>();
  function mainFont(p: number) {
    if (mainFonts.has(p)) return;
    mainFonts.set(p, false);
    const { family, url } = pageFont(p);
    const face = new FontFace(family, `url(${url})`);
    document.fonts.add(face);
    // Not here (offline, evicted): the page is drawn again in the text's font, so what a take lights still shows.
    void face.load().then(() => { mainFonts.set(p, true); bump(); }, () => { plain.add(p); arts.get(p)?.close(); arts.delete(p); asked.delete(p); wake(); });
  }
  const drawable = (a: PageArt) => !a.lay.wf.includes("QCF_P") || mainFonts.get(a.lay.page) === true;
  function prepare(p: number) {
    if (p < 1 || p > PAGES || arts.has(p) || asked.has(p)) return;
    if (!worker) {
      const lay = layoutPage(p, ayahsOf(p), headOf(p), data.lines?.[p - 1], nextOf(p)), { base, inked } = inkPage(lay, scale);
      arts.set(p, new PageArt(lay, scale, base, inked));
      return;
    }
    asked.add(p);
    const req: PageRequest = { id: generation, page: p, ayahs: ayahsOf(p), head: headOf(p), printed: data.lines?.[p - 1] ?? null, next: nextOf(p), scale, bare: true, style: style(), font: fontId() };
    worker.postMessage(req);
  }
  /** Every page drawn again (a new size or theme, the full text). `ghostsOnly`: only pages drawn before the text came. */
  function forget(ghostsOnly = false) {
    generation++;
    asked.clear();
    for (const [p, a] of arts) if (!ghostsOnly || a.lay.lines.some((l) => l.kind === "ghost")) { a.close(); arts.delete(p); }
    wake(); // the canvases shown stay until their new art comes (no blank page meanwhile)
  }

  // The full text, when the page has a moment.
  const idle = (cb: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(cb, { timeout: 2500 }) : setTimeout(cb, 1200));
  idle(() => void fetch(dataUrl("/quran-text.txt")).then((r) => (r.ok ? r.text() : Promise.reject(r.status))).then((tx) => {
    if (full) return;
    lines = tx.split("\n");
    forget(true);
    idle(() => strip.prepare()); // the verses packed ahead: turning the phone shows them at once
  }, () => {}));

  // ------------------------------------------------------------------------------------------- Drawing
  let at = 1; // the page in view
  let placed = 1; // the page the app last put in view
  let frame = 0;
  function wake() { if (!frame) frame = requestAnimationFrame(tick); }
  function tick() {
    frame = 0;
    const now = performance.now();
    let busy = false;
    // The pages around the one in view get a canvas; the others give theirs back.
    for (const [p, s] of shown) if (Math.abs(p - at) > AROUND) { s.canvas.remove(); shown.delete(p); }
    for (const [p, a] of arts) if (Math.abs(p - at) > AROUND + 2) { a.close(); arts.delete(p); }
    for (let d = 0; d <= AROUND; d++) for (const p of d ? [at + d, at - d] : [at]) {
      if (p < 1 || p > PAGES) continue;
      labelHead(p);
      prepare(p);
      const art = arts.get(p);
      if (!art) continue;
      let s = shown.get(p);
      if (!s || s.art !== art) {
        s?.canvas.remove();
        const c = document.createElement("canvas");
        c.className = "reader-canvas";
        c.width = art.image.width; c.height = art.image.height;
        c.getContext("2d")!.drawImage(art.image, 0, 0);
        slides[p - 1].append(c);
        s = { art, canvas: c, drawn: -1, moving: false };
        shown.set(p, s);
      }
      if ((s.drawn !== version || s.moving) && drawable(art)) {
        const { moving, dirty } = art.draw(lights, now);
        s.moving = moving;
        if (dirty) s.canvas.getContext("2d")!.drawImage(art.image, dirty[0], dirty[1], dirty[2], dirty[3], dirty[0], dirty[1], dirty[2], dirty[3]);
        s.drawn = version;
      }
      busy ||= s.moving;
    }
    if (busy) wake();
    strip.render(lights, at, version);
  }

  // ------------------------------------------------------------------------------------------- Size and theme
  let W = 0;
  function layout() {
    const r = track.getBoundingClientRect();
    if (!r.width || !r.height) return;
    // Sideways the verses show instead (hidden page): it is only kept on its page, not drawn again at this size.
    if (matchMedia(SIDEWAYS).matches && root.querySelector(".verse-strip.ready")) { if (W !== r.width) { W = r.width; jump(at); } return; }
    // The rows above and below the page (the header; the page number, with the home bar's room): as the CSS sets them.
    // Unread (not laid out): the page number's place says where the bottom row begins.
    const rows = getComputedStyle(slides[0]).gridTemplateRows.split(" ").map((v) => parseFloat(v));
    const s0 = slides[0].getBoundingClientRect(), n0 = slides[0].querySelector(".reader-num")!.getBoundingClientRect();
    const head = rows[0] || 30, foot = rows.length > 2 && rows[2] ? rows[2] : n0.height ? s0.bottom - n0.top + 4 : 66;
    const room = r.height - head - foot;
    // The page's shape is the screen's (a phone), but never wider than a printed page's (a tablet or a computer).
    const h = Math.round(Math.max(1350, Math.min(2300, (PW * room) / r.width)));
    const cssW = Math.min(r.width, (room * PW) / h);
    const next = Math.round(cssW * Math.min(3, devicePixelRatio || 1)) / PW;
    root.style.setProperty("--page-w", `${cssW}px`);
    root.style.setProperty("--page-h", `${(cssW * h) / PW}px`);
    const old = pageStyle();
    const moved = W !== r.width;
    W = r.width;
    if (next !== scale || old.h !== h || !old.bare) {
      scale = next;
      setPageStyle({ bare: true, dark: old.bare ? old.dark : dark, h });
      forget();
    }
    if (moved) jump(at);
  }
  let resized = 0; // as the book: one layout once the size has stopped changing (iOS's bars animate it)
  new ResizeObserver(() => { clearTimeout(resized); resized = window.setTimeout(layout, 50); }).observe(track);

  // ------------------------------------------------------------------------------------------- Going to pages
  const scrolled = () => Math.round(Math.abs(track.scrollLeft) / (track.clientWidth || 1)) + 1;
  let auto = 0; // a slide the app asked for is under way (not the reader's own)
  let arriving: (() => void)[] = [];
  let target: number | null = null; // the page an app-driven turn goes to, until it has arrived
  let turns = 0;
  function jump(p: number) {
    auto = performance.now();
    target = null;
    track.scrollTo({ left: -(p - 1) * track.clientWidth, behavior: "instant" as ScrollBehavior });
    settle();
  }
  function go(p: number, smooth = true, byApp = true): Promise<void> {
    p = Math.max(1, Math.min(PAGES, p));
    if (byApp) placed = p;
    if (p === at && scrolled() === p) return Promise.resolve();
    auto = performance.now();
    const far = Math.abs(p - at) > 2 || matchMedia("(prefers-reduced-motion: reduce)").matches;
    at = p; target = p; wake();
    const turn = ++turns;
    track.scrollTo({ left: -(p - 1) * track.clientWidth, behavior: smooth && !far ? "smooth" : ("instant" as ScrollBehavior) });
    return new Promise((done) => {
      arriving.push(done);
      window.setTimeout(() => settle(), far ? 30 : 700); // arrived by then, mostly (else the scroll's end settles it)
      window.setTimeout(() => { if (turn === turns && target !== null) settle(true); }, 2000); // a scroll that never ends
    });
  }
  /** The page in view, once a slide has stopped; an app-driven one only once it has arrived (or `force`). */
  function settle(force = false) {
    const p = scrolled();
    if (target !== null) { if (p !== target && !force) return; target = null; }
    if (p !== at) { at = p; wake(); }
    edges();
    api.onTurn?.(at);
    const w = arriving; arriving = [];
    for (const f of w) f();
  }
  let settleTimer = 0;
  track.addEventListener("scroll", () => {
    const p = scrolled();
    if (target === null && p !== at) { at = p; wake(); } // an app-driven turn keeps its page while it slides
    clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      settle();
      // The reader's own slide (not one the app asked for).
      if (performance.now() - auto > 900) { strip.target(null); api.onUser?.(); } // the reader's own page now
    }, 120);
  }, { passive: true });
  function edges() {
    track.setAttribute("aria-label", t(`The mushaf, page ${at}. Swipe or use the arrow keys to turn the pages.`, `المصحف، الصفحة ${arabicDigits(at)}. اسحب أو استخدم الأسهم لتقليب الصفحات.`, `Le mushaf, page ${at}. Glissez ou utilisez les flèches pour tourner les pages.`));
  }
  track.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    strip.target(null); // the reader's own turn: the verse the app opened is forgotten
    void go(at + (e.key === "ArrowLeft" ? 1 : -1), true, false); // the next page is to the left; the reader's own turn
  });
  // A tap (not a slide) shows or hides the app's bars.
  let press: { x: number; y: number; t: number } | null = null;
  track.addEventListener("pointerdown", (e) => { press = { x: e.clientX, y: e.clientY, t: performance.now() }; target = null; }); // the reader's hand takes over
  track.addEventListener("pointerup", (e) => {
    const p = press; press = null;
    if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10 || performance.now() - p.t > 500) return;
    api.onTap?.();
  });

  // ------------------------------------------------------------------------------------------- The take's lights (as the book)
  let readingOn = false;
  let ahead = -1, aheadKey = "", aheadTimer = 0, keptAhead = -1;
  let mode: "rest" | "search" | "lock" = "rest";
  const bump = () => { version++; wake(); };
  function clear() {
    lights.said.clear(); lights.marks.clear(); lights.warns.clear(); lights.lits.clear(); lights.glows.clear();
    lights.current = lights.from = null;
    ahead = -1; keptAhead = -1; aheadKey = ""; clearTimeout(aheadTimer);
    bump();
  }
  /** Goes to the page an ayah is on; on the last word of a page, the next one is already up (see follow). */
  function show(i: number): Promise<void> {
    if (i === ahead) i += 1;
    return go(pageOf(i));
  }

  // The phone held sideways (the user's request, 2026-12-17): the same lights, two or three verses in big letters.
  const strip = createVerseStrip({
    root, total, ref, index, wordsOf, pageOf,
    firstOf: (p) => data.pages[Math.max(0, Math.min(data.pages.length - 1, p - 1))],
    surahName: (i) => meta.namesAr[surahOf[i]],
    ayahEnd: endMark, basmala: forFont(BASMALA), font: () => FONT, shape,
    onView: (p) => { void go(p, false, false); api.onUser?.(); },
    onTap: () => api.onTap?.(),
    query: SIDEWAYS,
    ready: () => full !== null || lines !== null,
    wantText: () => api.wantText?.(),
    reading: () => readingOn,
    wake: () => wake(),
  });
  matchMedia(SIDEWAYS).addEventListener("change", () => wake());
  addEventListener("resize", () => wake());

  const api: Reader = {
    total,
    names,
    index,
    page: pageOf,
    get current() { return at; },
    get placed() { return placed; },
    go(p) { void go(p); },
    firstOf: (p) => data.pages[Math.max(0, Math.min(data.pages.length - 1, p - 1))],
    onTap: null,
    wantText: null,
    restyle(d) {
      const s = pageStyle();
      if (s.bare && s.dark === d) return;
      dark = d;
      setPageStyle({ ...s, bare: true, dark: d });
      forget();
    },
    survey() { mode = "rest"; clear(); lights.revealed.clear(); followedAt = null; strip.target(null); },
    settle() {
      strip.target(null);
      mode = "rest";
      lights.said.clear(); lights.glows.clear();
      lights.current = lights.from = null;
      ahead = -1; keptAhead = -1; aheadKey = ""; clearTimeout(aheadTimer);
      bump();
    },
    search(candidates) {
      if (mode === "lock") clear();
      mode = "search";
      if (candidates.length) void go(pageOf(candidates[0]));
    },
    lock(i, still = false) {
      strip.target(null);
      const first = mode !== "lock";
      mode = "lock";
      if (still && i + 1 < total && pageOf(i + 1) !== pageOf(i) && pageOf(i + 1) === at) {
        ahead = i; keptAhead = i;
        return Promise.resolve();
      }
      keptAhead = -1;
      const arrived = show(i);
      if (first && !still) void arrived.then(() => {
        if (mode !== "lock") return;
        const [s, a] = ref(i);
        lights.glows.set(`${s}:${a}`, performance.now() + 250);
        bump();
      });
      return arrived;
    },
    progress() { wake(); },
    lit(indexes, move = true) {
      const searching = mode === "search";
      mode = "rest";
      lights.said.clear(); lights.lits.clear(); lights.current = lights.from = null;
      for (const i of indexes) { const [s, a] = ref(i); lights.lits.add(`${s}:${a}`); }
      strip.target(move && indexes.length ? indexes[0] : null); // sideways: the verse the app opens
      bump();
      if (!move) {
        clearTimeout(aheadTimer); aheadKey = "";
        if (searching && indexes.length) { ahead = -1; void show(indexes[indexes.length - 1]); }
      }
      if (move) ahead = keptAhead = -1;
      if (move && indexes.length) void show(indexes[0]);
    },
    follow(s, a, w) {
      const i0 = index(s, a), words = full?.get(`${s}:${a}`)?.words.length ?? 0;
      const last = readingOn && words && w >= words - 1 && i0 + 1 < total && pageOf(i0 + 1) !== pageOf(i0);
      const key = `${s}:${a}:${w}`;
      if (i0 !== keptAhead) keptAhead = -1;
      if (!last && i0 !== keptAhead) { clearTimeout(aheadTimer); aheadKey = ""; ahead = -1; }
      else if (aheadKey !== key) {
        aheadKey = key;
        clearTimeout(aheadTimer);
        aheadTimer = window.setTimeout(() => { if (aheadKey === key && readingOn) { ahead = i0; void show(i0); } }, TURN_DELAY);
      }
      const i = i0 === ahead ? i0 + 1 : i0, p = pageOf(i);
      if (p !== at) void show(i);
      if (lights.current) lights.said.add(lights.current);
      for (let j = 0; j < w; j++) lights.said.add(`${s}:${a}:${j}`);
      const k = `${s}:${a}:${w}`;
      if (k !== lights.current) { lights.from = lights.current; lights.current = k; lights.since = performance.now(); }
      const here = { i: i0, w };
      if (followedAt?.i !== here.i || followedAt.w !== here.w) {
        for (const q of passed(followedAt, here, wordsIn)) { const [ps, pa] = ref(q.i); lights.revealed.add(`${ps}:${pa}:${q.w}`); }
        followedAt = here;
      }
      bump();
    },
    mark(s, a, w, on) { const k = `${s}:${a}:${w}`; on ? lights.marks.add(k) : lights.marks.delete(k); bump(); },
    clearMarks() { lights.marks.clear(); lights.pasts.clear(); lights.warns.clear(); lights.pastWarns.clear(); bump(); },
    hide(on) { if (lights.hidden === on) return; lights.hidden = on; bump(); },
    warn(s, a, w) { lights.warns.add(`${s}:${a}:${w}`); bump(); },
    past(keys, warnKeys = []) {
      lights.pasts.clear(); for (const k of keys) lights.pasts.add(k);
      lights.pastWarns.clear(); for (const k of warnKeys) lights.pastWarns.add(k);
      bump();
    },
    setText(text) { if (full) return; full = text; forget(true); strip.reset(); idle(() => strip.prepare()); wake(); },
    onTurn: null,
    onUser: null,
    reading(on) { readingOn = on; },
    open(i) { api.survey(); strip.target(i); void show(i); },
  };

  setPageStyle({ ...pageStyle(), bare: true, dark });
  layout();
  edges();
  wake();
  return api;
}
