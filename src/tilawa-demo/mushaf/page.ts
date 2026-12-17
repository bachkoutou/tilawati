/**
 * A mushaf page, set and drawn on a canvas: fifteen justified lines in the Madani manner, the ornamented frame,
 * surah cartouches, the header and the page medallion. The renderer (gl.ts) maps the canvas onto a sheet of paper.
 *
 * Coordinates are page units (1000 wide); a canvas is drawn at `scale` pixels per unit. Line breaks are ours, set so
 * the page's ayahs fill its fifteen lines; the printed mushaf breaks its lines elsewhere.
 */

import { hidden } from "../../hifz";
import { forFont, KFGQPC, RIWAYAH, shownAyah } from "../../riwayah";
import { fontFor, register, storedFont, type FontId } from "../../quran-font";

export const PW = 1000;
export const PH = 1470;
// Experiment (the user's request, 2026-12-14): the font is chosen in Settings (src/quran-font.ts): Amiri Quran (the
// public app's), Scheherazade New, or the King Fahd Complex's Uthmanic Hafs (Hafs only). Warsh's and Qalun's signs are
// written as Amiri draws them (forFont). The pages worker has no storage: each request names the font (setFont).
let font = fontFor(storedFont(), RIWAYAH);
export let FONT = `"${font.family}"`;
/** The font's file for the pages worker: none for Amiri (the app's own, @fontsource). */
export let FONT_FILE: string | null = font.file;
/** The page's header (surah, juz) and number. */
export let HEAD_FONT = FONT;
export const fontId = (): FontId => font.id;
export function setFont(id: FontId): void {
  const f = fontFor(id, RIWAYAH);
  if (f.id === font.id) return;
  font = f; FONT = `"${f.family}"`; FONT_FILE = f.file; HEAD_FONT = FONT;
  live = false; widths.clear();
}
const KING_FAHD = () => font.family === "KFGQPC Hafs"; // the King Fahd font, and the 1405 print's fallback (no codes)
/** Signs written as the King Fahd font draws them (display only): the round zero over a silent letter (U+06DF, a blot
 * in this font) as U+06E0, and the sukun as the printed mushaf's (U+06E1). */
export const shape = (text: string): string => (KING_FAHD() ? text.replace(/\u06DF/g, "\u06E0").replace(/\u0652/g, "\u06E1") : text);
/** On the main thread: registers the page font when it has a file of its own (Amiri comes with the app's CSS). */
export function registerFont(): void { register(font); }
/** An ayah's end: ۝ and its number. */
export const ayahEnd = (n: number) => `۝${arabicDigits(n)}`;
/** An ayah's end as the page writes it in the text's font (the King Fahd font frames the number itself); none for
 * al-Fatiha's basmala in the Warsh build. */
export function endMark(surah: number, ayah: number): string | null {
  const shown = shownAyah(surah, ayah);
  return shown ? (KING_FAHD() ? arabicDigits(shown) : ayahEnd(shown)) : null;
}

let INK = "#1f1a12";
let COBALT = "#0b6b52"; // Tilawati: emerald (upstream cobalt #1c2ad2)
let GOLD = "#b48632";
let GOLD_LIGHT = "#dcbc75";
let PAPER = "#f5edd9";
/** The ayah's end marker. */
let AYAH = COBALT;

/**
 * Experiment (the reader, 2026-12-14): how pages look. The book (gl.ts) draws paper in a frame; the reader draws bare
 * pages, the text edge to edge on the app's own background, light or dark, `h` units tall (the screen's shape).
 */
export type PageStyle = { bare: boolean; dark: boolean; h: number };
let style: PageStyle = { bare: false, dark: false, h: PH };
export const pageStyle = (): PageStyle => style;
/** The green under a finished take's ayahs: none on the reader's pages, where the green words show what was read
 * (the user, 2026-12-15); the book keeps its band. */
export const litMarker = (): number => (style.bare ? 0 : 0.15);
/** Its green: on the dark reader's black, the dark palette's lighter one (the book's would not show). */
export const litTint = (): string => (style.bare && style.dark ? "52, 185, 143" : "11, 107, 82");
export const PALETTES = {
  book: { INK: "#1f1a12", COBALT: "#0b6b52", GOLD: "#b48632", GOLD_LIGHT: "#dcbc75", PAPER: "#f5edd9", AYAH: "#0b6b52" },
  light: { INK: "#16130e", COBALT: "#0b6b52", GOLD: "#a67a22", GOLD_LIGHT: "#d8b464", PAPER: "#fcfaf4", AYAH: "#a67a22" },
  dark: { INK: "#f1ece0", COBALT: "#34b98f", GOLD: "#c9a24f", GOLD_LIGHT: "#e6cc86", PAPER: "#000000", AYAH: "#c9a24f" },
} as const;
export function setPageStyle(s: PageStyle): void {
  style = s;
  const p = !s.bare ? PALETTES.book : s.dark ? PALETTES.dark : PALETTES.light;
  ({ INK, COBALT, GOLD, GOLD_LIGHT, PAPER, AYAH } = p);
}
const HEAT = "#d3121c"; // Tilawati: mistakes in red (upstream: orange #c9560a)
const WARN = "#c9560a"; // Tilawati: harakat and madd warnings in orange

export type Word = { k: string; a: string; text: string; x0: number; x1: number; y: number; end: boolean };
type Line = { kind: "text" | "sura" | "basmala" | "ghost"; y: number; words: Word[]; surah?: string; span?: [number, number] };
export interface Layout { page: number; h: number; f: number; /** The words' font (CSS). */ wf: string; lines: Line[]; opening: boolean; head: [string, string]; number: string; words: Map<string, Word> }
/** What the page holds: its ayahs in order (index: in the whole Quran), or null when the text isn't loaded yet. */
export type Ayah = { surah: number; ayah: number; index: number; words: string[]; name: string; /** The 1405 print: each word's glyph code in its page's font, then the ayah end's. */ glyphs?: string[]; /** That page font's family. */ glyphFont?: string };

/**
 * The printed page's lines (Madani mushaf, 15 lines): for each line, the code of its first token (ayah index × 256
 * + the word's 1-based position, or + 255 for the ayah's end marker), or 0 for a line with no words (a surah's title
 * or the basmala).
 */
export type Printed = number[];

export const BASMALA = KFGQPC ? "بِسْمِ اِ۬للَّهِ اِ۬لرَّحْمَٰنِ اِ۬لرَّحِيمِ" : "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
export const arabicDigits = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d]);

// Pages are set and drawn in a worker where the browser can (pages.worker.ts), and on the main thread where it can't.
type Canvas = HTMLCanvasElement | OffscreenCanvas;
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
function canvas(w: number, h: number): Canvas {
  if (typeof document === "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}
const ctx = (c: Canvas, read = false) => c.getContext("2d", read ? { willReadFrequently: true } : undefined) as Ctx;
type Source = Canvas | ImageBitmap;

// ----------------------------------------------------------------------------------------------- Setting the page
const measure = ctx(canvas(1, 1));
const widths = new Map<string, number>();
/** The font the page being set writes its words in: the page font of the 1405 print (QCF), or FONT. */
let wordFont: string | null = null;
function width(text: string): number {
  if (!live) fontLive(); // widths taken with a fallback font are dropped once the font is live
  const fam = wordFont ?? FONT, key = `${fam}\u0000${text}`; // the print's page fonts reuse codes page to page
  let w = widths.get(key);
  if (w === undefined) {
    measure.font = `100px ${fam}`;
    w = measure.measureText(text).width / 100;
    widths.set(key, w);
  }
  return w;
}

/**
 * Whether the canvas really draws with the Quran font: on an iPhone it can still draw with a fallback just after the
 * font reports loaded, and a page drawn then kept the other font (al-Fatiha, al-Baqarah's first page: the user's
 * report, 2026-12-13). Measured against monospace, so a missing font can't pass for it.
 */
let live = false;
export function fontLive(): boolean {
  if (live) return true; // once live, it stays: no more measuring
  const probe = "بِسۡمِ ۝١٢";
  measure.font = `100px ${FONT}, monospace`;
  const a = measure.measureText(probe).width;
  measure.font = "100px monospace";
  if (Math.abs(a - measure.measureText(probe).width) > 1) { live = true; widths.clear(); } // widths from before: the fallback's
  return live;
}
/** Waits (up to ms) until the font is live. */
export async function fontReady(ms = 4000): Promise<boolean> {
  for (let t = 0; t <= ms; t += 50) {
    if (fontLive()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return fontLive();
}

/** Measures words ahead of time (widths are cached). */
export function measureWords(words: string[]) { for (const w of words) width(w); }

// ----------------------------------------------------------------------------------------------- Kashida
// A justified line is filled as a scribe fills it: by drawing out letters with tatweel, then (what's left) between
// words. A letter can be drawn out toward the next only if it joins it.
const TATWEEL = "\u0640";
const NO_JOIN_AFTER = new Set([..."اأإآٱٲٳٵدذرزژوؤةۀء"]); // letters that don't join the letter after them
const LETTER = /[\u0620-\u064A\u066E\u066F\u0671-\u06D3\u06FA-\u06FC]/;

/** Where a word can be drawn out (string indexes, before a letter joined to the one before it), last first. */
export function kashidaSlots(text: string): number[] {
  const out: number[] = [];
  let prev = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === " ") break; // a pause mark follows the word: it isn't drawn out
    if (c === TATWEEL) { prev = c; continue; }
    if (!LETTER.test(c)) continue; // a mark sits on the letter before it
    // Not after a letter that doesn't join, not before hamza, and never between lam and alif (their ligature).
    if (prev && !NO_JOIN_AFTER.has(prev) && c !== "ء" && !(prev === "ل" && "اأإآٱ".includes(c))) out.push(i);
    prev = c;
  }
  return out.reverse();
}

/**
 * Widths (in f units) of a line's words drawn out to fill W: up to about 80% of the slack goes to tatweel, on the
 * longer half of the words that can take it (a few at most each), the rest to the spaces. Returns the new texts.
 */
function drawOut(toks: Token[], f: number, W: number, minGap: number): string[] {
  const texts = toks.map((t) => t.text);
  const total = () => texts.reduce((n, t) => n + width(t) * f, 0) + minGap * (texts.length - 1);
  const unit = width(TATWEEL) * f;
  // The King Fahd font: a little stretching, the rest in the spaces (as the printed page).
  let budget = Math.floor(((W - total()) * (KING_FAHD() ? 0.35 : 0.8)) / unit);
  if (budget <= 0) return texts;
  const cands = toks.map((t, i) => ({ i, slot: t.end ? undefined : kashidaSlots(t.text)[0] })).filter((c) => c.slot !== undefined);
  cands.sort((a, b) => toks[b.i].text.length - toks[a.i].text.length);
  const chosen = cands.slice(0, Math.max(1, Math.ceil(cands.length / 2))).sort((a, b) => a.i - b.i);
  const count = new Map<number, number>();
  for (let round = 0; round < (KING_FAHD() ? 2 : 5) && budget > 0; round++) for (const c of chosen) if (budget > 0) { count.set(c.i, (count.get(c.i) ?? 0) + 1); budget--; }
  const apply = () => chosen.forEach((c) => { const n = count.get(c.i) ?? 0, t = toks[c.i].text; texts[c.i] = t.slice(0, c.slot) + TATWEEL.repeat(n) + t.slice(c.slot); });
  apply();
  // Joined letters measure a little differently: draw back in if the line overshoots.
  while (total() > W) {
    const c = [...chosen].reverse().find((x) => (count.get(x.i) ?? 0) > 0);
    if (!c) break;
    count.set(c.i, count.get(c.i)! - 1);
    apply();
  }
  return texts;
}

type Token = { text: string; k: string; a: string; end: boolean; w: number; code: number };
type Block = { kind: "sura"; surah: string } | { kind: "basmala" } | { kind: "run"; tokens: Token[] };

/** Greedy lines for a run at font size f (page units); each line is a list of token indexes. */
function breakRun(tokens: Token[], f: number, W: number): number[][] {
  const lines: number[][] = [];
  let line: number[] = [], used = 0;
  const space = 0.24 * f;
  tokens.forEach((t, i) => {
    const w = t.w * f;
    // A word and the ayah marker after it stay on one line: a marker never starts a line.
    const next = tokens[i + 1]?.end ? space + tokens[i + 1].w * f : 0;
    if (line.length && !t.end && used + space + w + next > W) { lines.push(line); line = []; used = 0; }
    used += (line.length ? space : 0) + w;
    line.push(i);
  });
  if (line.length) lines.push(line);
  return lines;
}

type Planned = { kind: "text" | "sura" | "basmala"; surah?: string; tokens?: Token[]; last?: boolean };

/**
 * The printed page's lines over our tokens. Lines with no words are a surah's title and basmala: two before a
 * surah's first ayah, one (the basmala) when the title ended the previous page (or the title alone, for the surahs
 * without one), and the next surah's title at the foot of a page. Null when the codes don't fall on our tokens.
 */
function printedPlan(tokens: Token[], printed: Printed, next: string, surahOf: (t: Token) => [number, string]): Planned[] | null {
  const at = new Map(tokens.map((t, i) => [t.code, i]));
  const starts = printed.map((c) => (c ? at.get(c) : -1));
  if (starts.some((s) => s === undefined)) return null;
  const text = starts.filter((s): s is number => s! >= 0);
  if (text[0] !== 0 || text.some((s, i) => i && s <= text[i - 1])) return null;
  const plan: Planned[] = [];
  for (let l = 0; l < printed.length; l++) {
    if (printed[l]) {
      const from = starts[l]!, to = text[text.indexOf(from) + 1] ?? tokens.length;
      plan.push({ kind: "text", tokens: tokens.slice(from, to) });
      continue;
    }
    let j = l;
    while (j < printed.length && !printed[j]) j++;
    const n = j - l;
    if (j < printed.length) {
      const [s, name] = surahOf(tokens[starts[j]!]);
      const lines: Planned[] = n >= 2 || s === 1 || s === 9 ? [{ kind: "sura", surah: name }] : [];
      if (s !== 1 && s !== 9 && (n >= 2 || lines.length === 0)) lines.push({ kind: "basmala" });
      while (lines.length < n) lines.unshift({ kind: "sura", surah: name });
      plan.push(...lines.slice(0, n));
    } else for (let k = 0; k < n; k++) plan.push(k ? { kind: "basmala" } : { kind: "sura", surah: next });
    l = j - 1;
  }
  // A surah's last line, before a title, is set short and centred when it is short.
  plan.forEach((line, i) => { if (line.kind === "text") line.last = plan[i + 1]?.kind === "sura" || plan[i + 1]?.kind === "basmala"; });
  return plan;
}

export function layoutPage(page: number, ayahs: Ayah[] | null, head: [string, string], printed?: Printed | null, next = ""): Layout {
  const opening = page <= 2;
  const h = style.h;
  // The 1405 print: the words in the page's own font, by their glyph codes (every ayah of the page must have them).
  const glyphs = !!ayahs?.length && ayahs.every((a) => a.glyphFont && a.glyphs?.length === a.words.length + 1);
  const wf = glyphs ? `"${ayahs![0].glyphFont}"` : FONT;
  wordFont = glyphs ? wf : null;
  // The reader's bare page: the text edge to edge, the opening pages larger, in the middle of the screen.
  const [L, R, top, bottom, slots] = style.bare
    ? opening ? [90, 910, h * 0.3, h * 0.86, 8] : [22, 978, 20, h - 36, 15] // room below the last line's marks, above the page number
    : opening ? [250, 750, 470, 1110, 8] : [112, 888, 154, 1312, 15];
  const W = R - L, slot = (bottom - top) / slots;
  const lines: Line[] = [], words = new Map<string, Word>();
  const number = arabicDigits(page);
  if (!ayahs) {
    // Not loaded: lines of text drawn as strokes. A riffled page shows little more.
    for (let i = 0; i < slots; i++) lines.push({ kind: "ghost", y: top + slot * (i + 0.62), words: [] });
    return { page, h, f: slot * 0.4, wf, lines, opening, head, number, words };
  }
  const blocks: Block[] = [];
  let run: Token[] | null = null;
  const all: Token[] = [];
  for (const ay of ayahs) {
    const { surah, ayah, index, words: ws, name } = ay;
    if (ayah === 1) {
      blocks.push({ kind: "sura", surah: name });
      if (surah !== 1 && surah !== 9) blocks.push({ kind: "basmala" });
      run = null;
    }
    if (!run) blocks.push({ kind: "run", tokens: (run = []) });
    const a = `${surah}:${ayah}`;
    ws.forEach((raw, w) => { const text = glyphs ? ay.glyphs![w] : shape(raw); run!.push({ text, k: `${a}:${w}`, a, end: false, w: width(text), code: index * 256 + w + 1 }); });
    const shown = shownAyah(surah, ayah);
    if (!shown) continue; // the Warsh build: al-Fatiha's basmala has no number
    const end = glyphs ? ay.glyphs![ay.glyphs!.length - 1] : KING_FAHD() ? arabicDigits(shown) : ayahEnd(shown); // the King Fahd font frames the number itself
    run.push({ text: end, k: `${a}:end`, a, end: true, w: width(end), code: index * 256 + 255 });
  }
  for (const b of blocks) if (b.kind === "run") all.push(...b.tokens);
  const names = new Map(ayahs.map((x) => [`${x.surah}:${x.ayah}`, [x.surah, x.name] as [number, string]]));
  const print = printed && printed.length === slots ? printedPlan(all, printed, next, (t) => names.get(t.a)!) : null;
  if (print) return place(print, (line) => line.tokens!.reduce((n, t) => n + t.w, 0) + 0.2 * (line.tokens!.length - 1));
  return place(null, null);

  /**
   * Sets the planned lines on the page: the printed page's lines (the largest size at which its longest line fits),
   * or, without them, lines of our own breaking (the largest size at which the text fits the page's lines).
   */
  function place(printPlan: Planned[] | null, natural: ((line: Planned) => number) | null): Layout {
  const runs = blocks.filter((b): b is Extract<Block, { kind: "run" }> => b.kind === "run");
  const textSlots = slots - (blocks.length - runs.length);
  // The largest size at which the text fits its lines.
  const fits = (f: number) => runs.reduce((n, r) => n + breakRun(r.tokens, f, W).length, 0) <= textSlots;
  let lo = slot * 0.18, hi = slot * (opening ? 0.5 : printPlan ? 0.5 : 0.47);
  if (printPlan) lo = Math.min(hi, ...printPlan.filter((l) => l.kind === "text").map((l) => W / natural!(l)));
  else if (fits(hi)) lo = hi;
  else for (let n = 0; n < 16; n++) { const mid = (lo + hi) / 2; fits(mid) ? (lo = mid) : (hi = mid); }
  const f = lo;

  const plan: (Line & { tokens?: Token[]; idx?: number[]; last?: boolean })[] = [];
  if (printPlan) for (const p of printPlan) plan.push({ kind: p.kind, y: 0, words: [], surah: p.surah, tokens: p.tokens, idx: p.tokens?.map((_, i) => i), last: opening || p.last });
  else for (const b of blocks) {
    if (b.kind === "sura") plan.push({ kind: "sura", y: 0, words: [], surah: b.surah });
    else if (b.kind === "basmala") plan.push({ kind: "basmala", y: 0, words: [] });
    else {
      const ls = breakRun(b.tokens, f, W);
      ls.forEach((idx, i) => plan.push({ kind: "text", y: 0, words: [], tokens: b.tokens, idx, last: i === ls.length - 1 }));
    }
  }
  // Fewer lines than the page has: they spread to fill it, as a printed page's do (up to a point, then centre).
  const pitch = Math.min((bottom - top) / plan.length, slot * 1.22);
  const first = (bottom - top - pitch * plan.length) / 2;
  plan.forEach((line, i) => {
    const y0 = top + first + pitch * i;
    line.y = line.kind === "text" || line.kind === "basmala" ? y0 + pitch * 0.64 : y0 + pitch * 0.5;
    line.span = [y0 + (pitch - slot) / 2, y0 + (pitch + slot) / 2];
    if (line.kind === "text") {
      const toks = line.idx!.map((j) => line.tokens![j]);
      const sum = toks.reduce((n, t) => n + t.w * f, 0);
      const minGap = 0.24 * f;
      // Every line runs edge to edge, except a surah's short last line, which is centred.
      const justify = toks.length > 1 && !opening && (!line.last || sum + minGap * (toks.length - 1) > W * 0.82);
      const texts = justify ? drawOut(toks, f, W, minGap) : toks.map((t) => t.text);
      const ws = texts.map((t) => width(t) * f), drawn = ws.reduce((n, w) => n + w, 0);
      const gap = justify ? (W - drawn) / (toks.length - 1) : minGap;
      let x = justify ? R : R - (W - sum - gap * (toks.length - 1)) / 2;
      for (const [j, t] of toks.entries()) {
        const word: Word = { k: t.k, a: t.a, text: texts[j], x0: x - ws[j], x1: x, y: line.y, end: t.end };
        line.words.push(word);
        words.set(t.k, word);
        x -= ws[j] + gap;
      }
    }
    lines.push(line);
  });
  wordFont = null;
  return { page, h, f, wf, lines, opening, head, number, words };
  }
}

// ----------------------------------------------------------------------------------------------- Paper and ornament
let grain: Canvas | null = null;
/** A tile of paper: fine grain and a few long fibres. */
function grainTile(): Canvas {
  if (grain) return grain;
  const c = (grain = canvas(256, 256));
  const g = ctx(c);
  const img = g.createImageData(256, 256);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rnd();
    img.data[i] = 120; img.data[i + 1] = 95; img.data[i + 2] = 55;
    img.data[i + 3] = v < 0.5 ? v * 26 : 0;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = "rgba(140, 110, 60, 0.07)";
  g.lineWidth = 0.6;
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 256, y = rnd() * 256, a = rnd() * Math.PI, l = 6 + rnd() * 18;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 2, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  return c;
}

function star(g: Ctx, x: number, y: number, r: number, points = 8, inner = 0.55) {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (Math.PI * i) / points - Math.PI / 2, rr = i % 2 ? r * inner : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}

/** The frame: a band of eight-pointed stars between cobalt and gold rules, rosettes at the corners. */
function frame(g: Ctx, x0: number, y0: number, x1: number, y1: number) {
  const bw = 30;
  g.fillStyle = "rgba(220, 188, 117, 0.2)";
  g.fillRect(x0, y0, x1 - x0, bw); g.fillRect(x0, y1 - bw, x1 - x0, bw);
  g.fillRect(x0, y0 + bw, bw, y1 - y0 - 2 * bw); g.fillRect(x1 - bw, y0 + bw, bw, y1 - y0 - 2 * bw);
  g.strokeStyle = COBALT; g.lineWidth = 3.2; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
  g.strokeStyle = GOLD; g.lineWidth = 1.2; g.strokeRect(x0 + 5, y0 + 5, x1 - x0 - 10, y1 - y0 - 10);
  g.strokeStyle = GOLD; g.lineWidth = 1.2; g.strokeRect(x0 + bw - 5, y0 + bw - 5, x1 - x0 - 2 * bw + 10, y1 - y0 - 2 * bw + 10);
  g.strokeStyle = COBALT; g.lineWidth = 1.8; g.strokeRect(x0 + bw, y0 + bw, x1 - x0 - 2 * bw, y1 - y0 - 2 * bw);
  const motif = (x: number, y: number, i: number) => {
    if (i % 2) {
      g.fillStyle = COBALT; g.beginPath(); g.moveTo(x, y - 4.6); g.lineTo(x + 4.6, y); g.lineTo(x, y + 4.6); g.lineTo(x - 4.6, y); g.fill();
    } else {
      star(g, x, y, 9.6, 8, 0.6); g.fillStyle = GOLD_LIGHT; g.fill(); g.strokeStyle = COBALT; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = COBALT; g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
    }
  };
  const along = (ax: number, ay: number, bx: number, by: number) => {
    const len = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(len / 27));
    for (let i = 1; i < n; i++) motif(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, i);
  };
  const m = bw / 2, c = 40;
  along(x0 + c, y0 + m, x1 - c, y0 + m); along(x0 + c, y1 - m, x1 - c, y1 - m);
  along(x0 + m, y0 + c, x0 + m, y1 - c); along(x1 - m, y0 + c, x1 - m, y1 - c);
  for (const [x, y] of [[x0 + m, y0 + m], [x1 - m, y0 + m], [x0 + m, y1 - m], [x1 - m, y1 - m]]) {
    g.beginPath(); g.arc(x, y, 22, 0, Math.PI * 2); g.fillStyle = PAPER; g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 1.6; g.stroke();
    g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.strokeStyle = COBALT; g.lineWidth = 2; g.stroke();
    star(g, x, y, 14.5, 8, 0.5); g.fillStyle = COBALT; g.fill();
    star(g, x, y, 7, 8, 0.5); g.fillStyle = GOLD_LIGHT; g.fill();
  }
}

/** A surah's title: a gilt cartouche with the name on a paper plate, in one line of the page. */
function cartouche(g: Ctx, line: Line, L: number, R: number, f: number) {
  const [t, b] = line.span!, h = (b - t) * 0.84, y = (t + b) / 2, y0 = y - h / 2;
  if (style.bare) return bareCartouche(g, line, L, R, f, y0, h);
  g.save();
  g.fillStyle = "#efdfb4"; g.fillRect(L, y0, R - L, h);
  // A lattice of small lozenges.
  g.beginPath(); g.rect(L, y0, R - L, h); g.clip();
  g.strokeStyle = "rgba(11, 107, 82, 0.16)"; g.lineWidth = 1;
  for (let x = L - h; x < R + h; x += 14) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x + h, y0 + h); g.moveTo(x + h, y0); g.lineTo(x, y0 + h); g.stroke(); }
  g.restore();
  g.strokeStyle = COBALT; g.lineWidth = 2.6; g.strokeRect(L, y0, R - L, h);
  g.strokeStyle = GOLD; g.lineWidth = 1.1; g.strokeRect(L + 4, y0 + 4, R - L - 8, h - 8);
  // The plate.
  const pw = (R - L) * 0.46, px = (L + R) / 2 - pw / 2, ph = h * 0.7, py = y - ph / 2, r = ph / 2;
  g.beginPath(); g.roundRect(px, py, pw, ph, r);
  g.fillStyle = PAPER; g.fill(); g.strokeStyle = COBALT; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.roundRect(px + 4, py + 4, pw - 8, ph - 8, r - 4); g.strokeStyle = GOLD; g.lineWidth = 1; g.stroke();
  for (const x of [L + h * 0.62, R - h * 0.62]) {
    g.beginPath(); g.arc(x, y, h * 0.34, 0, Math.PI * 2); g.fillStyle = PAPER; g.fill(); g.strokeStyle = GOLD; g.lineWidth = 1.2; g.stroke();
    star(g, x, y, h * 0.27, 8, 0.52); g.fillStyle = COBALT; g.fill();
    star(g, x, y, h * 0.12, 8, 0.5); g.fillStyle = GOLD_LIGHT; g.fill();
  }
  g.fillStyle = COBALT; g.textAlign = "center";
  g.font = `${Math.min(f * 0.95, h * 0.5)}px ${FONT}`;
  g.fillText(`سورة ${line.surah}`, (L + R) / 2, y + h * 0.16);
  g.textAlign = "right";
}

/** The reader's surah title: a gold-ruled band with rosettes at its ends, the name in the middle. */
function bareCartouche(g: Ctx, line: Line, L: number, R: number, f: number, y0: number, h: number) {
  const y = y0 + h / 2, r = h * 0.22;
  g.save();
  g.beginPath(); g.roundRect(L + 4, y0, R - L - 8, h, r);
  g.fillStyle = style.dark ? "rgba(201, 162, 79, 0.07)" : "rgba(166, 122, 34, 0.06)"; g.fill();
  g.strokeStyle = GOLD; g.lineWidth = 2.4; g.stroke();
  g.beginPath(); g.roundRect(L + 11, y0 + 7, R - L - 22, h - 14, r * 0.7); g.lineWidth = 1; g.stroke();
  // The middle panel, its ends curved in.
  const pw = (R - L) * 0.6, px = (L + R) / 2 - pw / 2, ph = h * 0.68, py = y - ph / 2;
  g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2); g.fillStyle = PAPER; g.fill(); g.lineWidth = 1.6; g.stroke();
  for (const x of [L + h * 0.75, R - h * 0.75]) {
    g.beginPath(); g.arc(x, y, h * 0.3, 0, Math.PI * 2); g.lineWidth = 1.4; g.stroke();
    star(g, x, y, h * 0.24, 8, 0.55); g.fillStyle = GOLD; g.fill();
    star(g, x, y, h * 0.1, 8, 0.5); g.fillStyle = PAPER; g.fill();
  }
  g.fillStyle = INK; g.textAlign = "center";
  g.font = `${Math.min(f * 0.95, h * 0.5)}px ${HEAD_FONT}`;
  g.fillText(`سورة ${line.surah}`, (L + R) / 2, y + h * 0.16);
  g.restore();
  g.textAlign = "right";
}

const blanks = new Map<string, Canvas>();
/** Paper and frame, the same on every page: drawn once a scale (call ahead of time; it takes a while). */
export function blank(scale: number, opening: boolean): Canvas {
  const key = `${scale}:${opening}`;
  let c = blanks.get(key);
  if (c) return c;
  if (blanks.size > 6) blanks.clear();
  c = canvas(Math.round(PW * scale), Math.round(PH * scale));
  const g = ctx(c);
  g.scale(scale, scale);
  g.fillStyle = PAPER; g.fillRect(0, 0, PW, PH);
  // Mottling and a faint toning toward the edges, as old paper has.
  const tone = g.createRadialGradient(PW / 2, PH * 0.46, PH * 0.25, PW / 2, PH / 2, PH * 0.78);
  tone.addColorStop(0, "rgba(255, 252, 240, 0.35)"); tone.addColorStop(1, "rgba(170, 130, 60, 0.13)");
  g.fillStyle = tone; g.fillRect(0, 0, PW, PH);
  g.save();
  g.scale(1 / scale, 1 / scale);
  g.fillStyle = g.createPattern(grainTile(), "repeat")!;
  g.fillRect(0, 0, PW * scale, PH * scale);
  g.restore();
  frame(g, 48, 96, 952, 1370);
  if (opening) {
    // The opening pages: the text sits in a medallion of its own.
    const x0 = 196, x1 = 804, y0 = 330, y1 = 1190;
    g.save();
    g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y0 + 160); g.quadraticCurveTo(x0, y0, PW / 2, y0 - 40); g.quadraticCurveTo(x1, y0, x1, y0 + 160); g.lineTo(x1, y1); g.closePath();
    g.fillStyle = "rgba(220, 188, 117, 0.14)"; g.fill();
    g.strokeStyle = COBALT; g.lineWidth = 2.6; g.stroke();
    g.setLineDash([2, 7]); g.strokeStyle = GOLD; g.lineWidth = 2.4; g.lineCap = "round";
    g.translate(PW / 2, (y0 + y1) / 2); g.scale(0.955, 0.965); g.translate(-PW / 2, -(y0 + y1) / 2); g.stroke();
    g.restore();
    for (let i = 0; i < 7; i++) { const x = 230 + i * 90; star(g, x, 1240, 9, 8, 0.6); g.fillStyle = i % 2 ? COBALT : GOLD_LIGHT; g.fill(); }
  }
  blanks.set(key, c);
  return c;
}

/** The page: paper, frame, header, cartouches and the page medallion. Words are drawn over it (see draw). */
function paintBase(lay: Layout, scale: number): Canvas {
  const c = canvas(Math.round(PW * scale), Math.round(lay.h * scale));
  const g = ctx(c);
  if (style.bare) { g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height); }
  else g.drawImage(blank(scale, lay.opening), 0, 0);
  g.scale(scale, scale);
  g.direction = "rtl";
  g.textAlign = "right";
  g.textBaseline = "alphabetic";
  if (!style.bare) paintHead(g, lay);
  const [L, R] = style.bare ? (lay.opening ? [90, 910] : [22, 978]) : lay.opening ? [250, 750] : [112, 888];
  paintLines(g, lay, L, R);
  return c;
}

/** The book's header (surah, juz) and page medallion; the reader shows its own, around the page. */
function paintHead(g: Ctx, lay: Layout) {
  // Header: the surah at the right, the juz at the left.
  g.fillStyle = COBALT;
  g.font = `31px ${HEAD_FONT}`;
  g.fillText(lay.head[0], 940, 70);
  g.textAlign = "left";
  g.fillText(lay.head[1], 60, 70);
  g.textAlign = "right";
  // The page number in a small medallion.
  star(g, PW / 2, 1418, 34, 12, 0.84); g.fillStyle = PAPER; g.fill(); g.strokeStyle = GOLD; g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.arc(PW / 2, 1418, 24, 0, Math.PI * 2); g.strokeStyle = COBALT; g.lineWidth = 1.4; g.stroke();
  g.textAlign = "center"; g.font = `30px ${HEAD_FONT}`; g.fillStyle = COBALT;
  g.fillText(lay.number, PW / 2, 1428);
  g.textAlign = "right";
}

function paintLines(g: Ctx, lay: Layout, L: number, R: number) {
  for (const line of lay.lines) {
    if (line.kind === "sura") cartouche(g, line, L, R, lay.f);
    else if (line.kind === "basmala") {
      g.fillStyle = INK; g.font = `${lay.f}px ${FONT}`; g.textAlign = "center";
      g.fillText(shape(forFont(BASMALA)), PW / 2, line.y); g.textAlign = "right";
    } else if (line.kind === "ghost") {
      g.fillStyle = style.dark && style.bare ? "rgba(241, 236, 224, 0.16)" : "rgba(35, 28, 18, 0.24)";
      let x = R, n = 0;
      while (x > L + 30) { const w = 30 + (((lay.page * 31 + line.y * 7 + n++ * 53) % 97) / 97) * 90; g.beginPath(); g.roundRect(Math.max(L, x - w), line.y - lay.f * 0.42, Math.min(w, x - L), lay.f * 0.42, 4); g.fill(); x -= w + 16; }
    }
  }
}

const plainInk = (w: Word) => (w.end ? AYAH : INK);
/** A word's ink, mistakes and hifz aside: green once recited (said, the cursor's, and the ayahs of a take that ended:
 * the user kept them, 2026-12-14), else the page's. Orange where worth a second look. */
export function wordInk(l: Lights, w: Word): string {
  if ((l.warns.has(w.k) || l.pastWarns.has(w.k)) && w.k !== l.current) return WARN;
  return w.k === l.current || l.said.has(w.k) || l.lits.has(w.a) ? COBALT : plainInk(w);
}

/** A page as it's printed: the bare page (for redrawing what a take lights) and the page with its words. */
export function inkPage(lay: Layout, scale: number): { base: Canvas; inked: Canvas } {
  const base = paintBase(lay, scale);
  const inked = canvas(base.width, base.height);
  const g = ctx(inked);
  g.drawImage(base, 0, 0);
  g.scale(scale, scale);
  g.direction = "rtl"; g.textAlign = "right"; g.textBaseline = "alphabetic";
  g.font = `${lay.f}px ${lay.wf}`;
  for (const w of lay.words.values()) { g.fillStyle = plainInk(w); g.fillText(w.text, w.x1, w.y); }
  return { base, inked };
}

// ----------------------------------------------------------------------------------------------- Words and what's lit
/** What a take has lit, shared by every page. Times are performance.now(). */
export interface Lights {
  said: Set<string>;
  marks: Set<string>;
  /** Tilawati: mistakes from earlier sittings of the session ("surah:ayah:word"). */
  pasts: Set<string>;
  /** Tilawati: words with a harakat or madd warning (orange). */
  warns: Set<string>;
  /** Tilawati: warnings from earlier sittings of the session (orange too). */
  pastWarns: Set<string>;
  lits: Set<string>;
  current: string | null;
  /** The word the cursor glides from, and when it set off. */
  from: string | null;
  since: number;
  /** Ayahs lighting up on a lock: ayah key → start time. */
  glows: Map<string, number>;
  hover: string | null;
  /** Tilawati: hifz mode: words not recited yet aren't drawn (see hifz.ts). */
  hidden?: boolean;
  /** Tilawati: hifz mode: the words recited in this take (see hifz.ts). Only a new take empties it. */
  revealed: Set<string>;
}

/** Tilawati: the ink of a word hifz mode hides: nothing is drawn. */
const HIDDEN = "none";

const CURSOR_MS = 240, GLOW_MS = 2300, GLOW_STEP = 45;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * A page at one scale with this take's lights. Until something on it is lit it is just the printed page; then it
 * gets a canvas of its own, and each draw redraws only what changed.
 */
export class PageArt {
  readonly lay: Layout;
  readonly scale: number;
  private readonly base: Source;
  private readonly inked: Source;
  canvas: Canvas | null = null;
  private g: Ctx | null = null;
  private readonly w: number;
  private readonly h: number;

  constructor(lay: Layout, scale: number, base: Source, inked: Source) {
    this.lay = lay; this.scale = scale; this.base = base; this.inked = inked;
    this.w = Math.round(PW * scale); this.h = Math.round(lay.h * scale);
  }

  /** What the page looks like now. */
  get image(): Source { return this.canvas ?? this.inked; }

  /** Gives the page its own canvas ahead of lighting it (copying a worker's bitmap takes a moment). */
  warm() {
    if (this.canvas) return;
    this.canvas = canvas(this.w, this.h);
    // Kept in memory, not on the GPU: each change is read back as just its region (pixels) for the texture.
    this.g = ctx(this.canvas, true);
    this.g.drawImage(this.inked, 0, 0);
    for (const w of this.lay.words.values()) this.sigs.set(w.k, `${plainInk(w)}|0|false`);
  }

  /** The pixels of a region this page redrew, for uploading. */
  pixels([x, y, w, h]: Rect): ImageData { return this.g!.getImageData(x, y, w, h); }

  /** Lets go of the worker's bitmaps. */
  close() { for (const b of [this.base, this.inked]) if (typeof ImageBitmap !== "undefined" && b instanceof ImageBitmap) b.close(); }

  private sigs = new Map<string, string>();
  private pill = "";
  private pillBox: Rect | null = null;

  /**
   * Draws what changed since the last draw. Returns whether something is still moving (the cursor, a glow) and the
   * region redrawn, in canvas pixels (null: nothing changed), so only that region needs uploading.
   */
  draw(l: Lights, now: number): { moving: boolean; dirty: Rect | null } {
    const { lay } = this, f = lay.f;
    let moving = false;
    const box = (w: Word, padX = 0.12, top = 0.98, bottom = 0.6): Rect => [w.x0 - f * padX, w.y - f * top, w.x1 - w.x0 + 2 * f * padX, f * (top + bottom)];

    // Each word's look: its ink, and the marker under it (a finished take's ayahs, an ayah lighting up on a lock).
    const looks = new Map<Word, { ink: string; marker: number; hover: boolean }>();
    for (const w of lay.words.values()) {
      let marker = l.lits.has(w.a) ? litMarker() : 0;
      const start = l.glows.get(w.a);
      if (start !== undefined) {
        const word = Number(w.k.split(":")[2]);
        const t = (now - start - (Number.isNaN(word) ? 0 : word) * GLOW_STEP) / GLOW_MS;
        if (t < 1) moving = true;
        if (t > 0 && t < 1) marker = Math.max(marker, t < 0.22 ? (t / 0.22) * 0.26 : 0.26 * (1 - (t - 0.22) / 0.78) ** 1.4);
      }
      // Tilawati: the session's mistakes stay red, this sitting's and earlier ones alike.
      const mark = l.marks.has(w.k) || l.pasts.has(w.k);
      const ink = hidden(l, w) ? HIDDEN : mark ? HEAT : wordInk(l, w);
      looks.set(w, { ink, marker: Math.round(marker * 400) / 400, hover: l.hover === w.k && l.hover !== l.current });
    }

    // The cursor: a cobalt pill that glides from the last word to this one along the line.
    let pill: { r: Rect; alpha: number; heat: boolean } | null = null;
    const cur = l.current ? lay.words.get(l.current) : undefined;
    if (cur) {
      const t = Math.min(1, Math.max(0, (now - l.since) / CURSOR_MS)), e = easeOut(t);
      if (t < 1) moving = true;
      const prev = l.from ? lay.words.get(l.from) : undefined;
      let [x, y, bw, bh] = box(cur);
      let alpha = 1;
      if (prev && prev.y === cur.y) {
        const [px, , pw] = box(prev);
        x = px + (x - px) * e; bw = pw + (bw - pw) * e;
      } else if (t < 1) {
        alpha = e;
        const grow = 0.86 + 0.14 * e;
        x += (bw * (1 - grow)) / 2; y += (bh * (1 - grow)) / 2; bw *= grow; bh *= grow;
      }
      pill = { r: [x, y, bw, bh], alpha, heat: l.marks.has(cur.k) };
    }

    // Nothing lit yet: the printed page will do.
    if (!this.canvas) {
      if (!pill && [...looks].every(([w, k]) => k.ink === plainInk(w) && !k.marker && !k.hover)) return { moving, dirty: null };
      this.warm();
    }
    const g = this.g!;

    // What changed: words whose look changed, and where the pill was and is.
    let dirty: Rect | null = null;
    const add = (r: Rect) => (dirty = dirty ? union(dirty, r) : r);
    const margin = (r: Rect, m: number): Rect => [r[0] - m, r[1] - m, r[2] + 2 * m, r[3] + 2 * m];
    for (const [w, look] of looks) {
      const sig = `${look.ink}|${look.marker}|${look.hover}`;
      if (this.sigs.get(w.k) !== sig) { this.sigs.set(w.k, sig); add(margin(box(w, 0.2), f * 0.2)); }
    }
    const pillSig = pill ? `${pill.r.map((v) => v.toFixed(1))}|${pill.alpha.toFixed(3)}|${pill.heat}` : "";
    if (pillSig !== this.pill) {
      if (this.pillBox) add(this.pillBox);
      if (pill) add((this.pillBox = margin(pill.r, f * 0.75)));
      else this.pillBox = null;
      this.pill = pillSig;
    }
    if (!dirty) return { moving, dirty: null };
    const d = dirty as Rect;
    const R: Rect = [Math.max(0, Math.floor(d[0] * this.scale)), Math.max(0, Math.floor(d[1] * this.scale)), 0, 0];
    R[2] = Math.min(this.w, Math.ceil((d[0] + d[2]) * this.scale)) - R[0];
    R[3] = Math.min(this.h, Math.ceil((d[1] + d[3]) * this.scale)) - R[1];
    if (R[2] <= 0 || R[3] <= 0) return { moving, dirty: null };

    // Redraw that region: the bare page, then markers, the pill and the words that touch it.
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.beginPath(); g.rect(R[0], R[1], R[2], R[3]); g.clip();
    g.drawImage(this.base, R[0], R[1], R[2], R[3], R[0], R[1], R[2], R[3]);
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    g.direction = "rtl"; g.textAlign = "right"; g.textBaseline = "alphabetic";
    const inside = (r: Rect) => r[0] < d[0] + d[2] && r[0] + r[2] > d[0] && r[1] < d[1] + d[3] && r[1] + r[3] > d[1];
    // Words whose ink can reach into the region (marks stack high above Arabic letters), redrawn clipped to it.
    // Tilawati: a word hifz mode hides isn't drawn at all: no ink, no marker, no mark.
    const touching = [...looks].filter(([w, look]) => look.ink !== HIDDEN && inside(margin(box(w, 0.2), f * 0.5)));
    for (const [w, look] of touching) {
      if (look.marker > 0.002) {
        const [x, y, bw, bh] = box(w, 0.2, 0.62, 0.42);
        g.fillStyle = `rgba(${litTint()}, ${look.marker})`;
        g.beginPath(); g.roundRect(x, y, bw, bh, f * (style.bare ? 0.3 : 0.14)); g.fill();
      }
      // Tilawati: a word flagged as a mistake gets a red background, from the moment it is suspected.
      if ((l.marks.has(w.k) || l.pasts.has(w.k)) && w.k !== l.current) {
        const [x, y, bw, bh] = box(w);
        g.fillStyle = "rgba(211, 18, 28, 0.2)"; g.beginPath(); g.roundRect(x, y, bw, bh, f * 0.3); g.fill();
      }
      else if ((l.warns.has(w.k) || l.pastWarns.has(w.k)) && w.k !== l.current) {
        const [x, y, bw, bh] = box(w);
        g.fillStyle = "rgba(201, 86, 10, 0.18)"; g.beginPath(); g.roundRect(x, y, bw, bh, f * 0.3); g.fill();
      }
      if (look.hover) {
        const [x, y, bw, bh] = box(w);
        g.fillStyle = "rgba(11, 107, 82, 0.08)"; g.beginPath(); g.roundRect(x, y, bw, bh, f * 0.3); g.fill();
      }
    }
    if (pill) {
      g.save();
      g.globalAlpha = pill.alpha;
      g.shadowColor = pill.heat ? "rgba(211, 18, 28, 0.45)" : "rgba(11, 107, 82, 0.45)";
      g.shadowBlur = f * 0.5 * this.scale; g.shadowOffsetY = f * 0.12 * this.scale;
      g.fillStyle = pill.heat ? HEAT : COBALT;
      g.beginPath(); g.roundRect(...pill.r, f * 0.32); g.fill();
      g.restore();
    }
    // The words: ink, cobalt once said, orange when worth a second look, paper on the cursor.
    g.font = `${f}px ${lay.wf}`;
    for (const [w, look] of touching) {
      g.fillStyle = look.ink;
      g.fillText(w.text, w.x1, w.y);
      if ((l.marks.has(w.k) || l.pasts.has(w.k)) && w.k !== l.current) {
        // A wavy rule under the word.
        g.strokeStyle = "rgba(211, 18, 28, 0.8)"; g.lineWidth = f * 0.045;
        g.beginPath();
        for (let x = w.x0; x <= w.x1; x += f * 0.06) g.lineTo(x, w.y + f * 0.5 + Math.sin((x - w.x0) / (f * 0.09)) * f * 0.045);
        g.stroke();
      }
    }
    // Under the pill the words are paper-coloured: as it glides, it reads like a lens moving along the line.
    if (pill) {
      g.save();
      g.globalAlpha = pill.alpha;
      g.beginPath(); g.roundRect(...pill.r, f * 0.32); g.clip();
      g.fillStyle = PAPER;
      for (const [w] of touching) if (w.x1 > pill.r[0] && w.x0 < pill.r[0] + pill.r[2] && Math.abs(w.y - cur!.y) < f) g.fillText(w.text, w.x1, w.y);
      g.restore();
    }
    g.restore();
    return { moving, dirty: R };
  }
}

export type Rect = [number, number, number, number];
const union = (a: Rect, b: Rect): Rect => {
  const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
  return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y];
};
