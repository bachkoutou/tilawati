/**
 * Tilawati: the sideways view (the user's request, 2026-12-17). A phone held sideways shows two or three verses in big
 * letters instead of the page, easier to read from a distance; the slides go sideways as the recitation moves on (and
 * under the finger). The same lights as the page (reader.ts): green once said, red for a mistake, orange for a
 * warning, hidden in hifz mode until recited.
 */

import { hidden } from "../hifz";
import type { Lights } from "./mushaf/page";

/** A run of one verse's words: [from, to). */
export type Segment = { i: number; from: number; to: number };

/**
 * Verses packed into slides, in mushaf order: whole verses together up to `max` words; a surah starts a slide of its
 * own; a verse longer than `max` is split into even parts, each a slide.
 */
export function packSlides(total: number, words: (i: number) => number, surahStart: (i: number) => boolean, max: number): Segment[][] {
  const slides: Segment[][] = [];
  let cur: Segment[] = [], n = 0;
  const flush = () => { if (cur.length) slides.push(cur); cur = []; n = 0; };
  for (let i = 0; i < total; i++) {
    const w = Math.max(1, words(i));
    if (surahStart(i)) flush();
    if (w > max) {
      flush();
      const parts = Math.ceil(w / max), size = Math.ceil(w / parts);
      for (let from = 0; from < w; from += size) slides.push([{ i, from, to: Math.min(w, from + size) }]);
      continue;
    }
    if (n + w > max) flush();
    cur.push({ i, from: 0, to: w });
    n += w;
  }
  flush();
  return slides;
}

/** The slide holding a verse's word (binary search: slides are in mushaf order). */
export function slideFor(slides: Segment[][], i: number, w: number): number {
  let lo = 0, hi = slides.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1, s = slides[m][0];
    if (s.i < i || (s.i === i && s.from <= w)) lo = m; else hi = m - 1;
  }
  return lo;
}

/** How many words a slide holds at this size: the lines that fit, each about 2.3em a word, kept a little short. */
export function wordsFit(width: number, height: number, size: number): number {
  const lines = Math.max(1, Math.floor(height / (size * 2.1)));
  const perLine = Math.max(1, Math.floor(width / (size * 2.3)));
  return Math.max(6, Math.floor(lines * perLine * 0.9));
}

export interface VerseStrip {
  /** Shown (the phone is sideways): builds the slides the first time and on a new size. */
  readonly on: boolean;
  /** Draws what the take has lit, and goes to the word being recited (or the page in view's first verse). */
  render(l: Lights, page: number, version: number): void;
  /** The full text has come: the slides are packed again on its words. */
  reset(): void;
}

type Deps = {
  root: HTMLElement;
  total: number;
  ref: (i: number) => readonly [number, number];
  index: (s: number, a: number) => number;
  wordsOf: (i: number) => string[] | null;
  pageOf: (i: number) => number;
  firstOf: (page: number) => number;
  surahName: (i: number) => string;
  /** An ayah's end mark, or none (see page.ts). */
  ayahEnd: (s: number, a: number) => string | null;
  basmala: string;
  font: () => string;
  shape: (text: string) => string;
  /** The reader slid the verses to another page's: the page turns under them (the reader's own turn). */
  onView: (page: number) => void;
  onTap: () => void;
  query: string;
  /** The full text is loaded (until then the verses' words aren't known: nothing is packed). */
  ready: () => boolean;
  wantText: () => void;
};

export function createVerseStrip(d: Deps): VerseStrip {
  const strip = document.createElement("div");
  strip.className = "verse-strip";
  strip.dir = "rtl";
  strip.setAttribute("aria-hidden", "true"); // the page's track keeps the reader's place for assistive technology
  const track = document.createElement("div");
  track.className = "verse-track";
  strip.append(track);
  d.root.append(strip);

  const media = matchMedia(d.query);
  let slides: Segment[][] = [];
  let els: HTMLElement[] = [];
  let filled = new Map<number, HTMLElement[]>(); // slide → its word spans
  let size = { w: 0, h: 0, fs: 0 };
  let at = -1; // the slide in view
  let anchor = ""; // what the strip last went to: a word ("s:a:w") or a page ("p:n")
  let drawn = -1, drawnPage = -1, lastLights: Lights | null = null;
  let auto = 0; // a slide the app asked for is under way
  let asked = false; // the full text, once

  function build() {
    const r = strip.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    if (!d.ready()) { if (!asked) { asked = true; d.wantText(); } return false; }
    const fs = Math.round(Math.max(28, Math.min(64, r.height * 0.12)));
    if (size.w === r.width && size.h === r.height && slides.length) return true;
    size = { w: r.width, h: r.height, fs };
    strip.style.setProperty("--verse-size", `${fs}px`);
    const max = wordsFit(r.width - 64, r.height - 72, fs);
    slides = packSlides(d.total, (i) => d.wordsOf(i)?.length ?? 1, (i) => d.ref(i)[1] === 1, max);
    els = slides.map(() => { const e = document.createElement("div"); e.className = "verse-slide"; return e; });
    track.replaceChildren(...els);
    filled = new Map();
    at = -1; anchor = ""; drawn = -1;
    return true;
  }

  function fill(k: number) {
    if (k < 0 || k >= slides.length || filled.has(k)) return;
    const box = document.createElement("div");
    box.className = "verse-text";
    box.style.fontFamily = d.font();
    const spans: HTMLElement[] = [];
    for (const seg of slides[k]) {
      const [s, a] = d.ref(seg.i), words = d.wordsOf(seg.i) ?? [];
      if (a === 1 && seg.from === 0) {
        const head = document.createElement("div");
        head.className = "verse-surah";
        head.textContent = `سورة ${d.surahName(seg.i)}`;
        box.append(head);
        if (s !== 1 && s !== 9) { const b = document.createElement("div"); b.className = "verse-basmala"; b.textContent = d.shape(d.basmala); box.append(b); }
      }
      for (let w = seg.from; w < seg.to && w < words.length; w++) {
        const span = document.createElement("span");
        span.className = "verse-word";
        span.dataset.k = `${s}:${a}:${w}`;
        span.dataset.a = `${s}:${a}`;
        span.textContent = d.shape(words[w]);
        box.append(span, " ");
        spans.push(span);
      }
      const mark = seg.to >= words.length ? d.ayahEnd(s, a) : null;
      if (mark) {
        const end = document.createElement("span");
        end.className = "verse-end";
        end.textContent = mark;
        box.append(end, " ");
      }
    }
    els[k].replaceChildren(box);
    filled.set(k, spans);
    // Too long for the slide at this size (long words): smaller letters, never cut.
    const cs = getComputedStyle(els[k]), room = els[k].clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    let scale = 1;
    while (box.scrollHeight > room && scale > 0.6) box.style.fontSize = `${(scale -= 0.06) * size.fs}px`;
  }

  function paint(n: number, l: Lights) {
    for (const span of filled.get(n) ?? []) {
      const k = span.dataset.k!;
      const look = hidden(l, { k, end: false }) ? "veiled" : l.marks.has(k) || l.pasts.has(k) ? "heat"
        : (l.warns.has(k) || l.pastWarns.has(k)) && k !== l.current ? "warn"
        : k === l.current || l.said.has(k) || l.lits.has(span.dataset.a!) ? "said" : "";
      span.className = `verse-word${look ? ` ${look}` : ""}${k === l.current ? " current" : ""}`;
    }
  }

  function goTo(k: number) {
    if (k === at && scrolled() === k) return;
    const far = Math.abs(k - at) > 2 || at < 0 || matchMedia("(prefers-reduced-motion: reduce)").matches;
    at = k;
    auto = performance.now();
    track.scrollTo({ left: -k * track.clientWidth, behavior: (far ? "instant" : "smooth") as ScrollBehavior });
    around();
  }
  const scrolled = () => Math.round(Math.abs(track.scrollLeft) / (track.clientWidth || 1));
  function around() {
    for (let k = at - 2; k <= at + 2; k++) { fill(k); if (lastLights) paint(k, lastLights); }
    // The slides far away give their words back.
    for (const k of [...filled.keys()]) if (Math.abs(k - at) > 4) { els[k].replaceChildren(); filled.delete(k); }
  }

  let settleTimer = 0;
  track.addEventListener("scroll", () => {
    clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      const k = scrolled();
      if (k === at) return;
      at = k;
      around();
      // The reader's own slide: the page turns under it, and the strip stays where the reader put it.
      if (performance.now() - auto > 900) {
        const p = d.pageOf(slides[k][0].i);
        anchor = `p:${p}`;
        d.onView(p);
      }
    }, 120);
  }, { passive: true });

  // A tap (not a slide) shows or hides the app's bars, as on the page.
  let press: { x: number; y: number; t: number } | null = null;
  track.addEventListener("pointerdown", (e) => { press = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  track.addEventListener("pointerup", (e) => {
    const p = press; press = null;
    if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10 || performance.now() - p.t > 500) return;
    d.onTap();
  });

  const api: VerseStrip = {
    get on() { return media.matches; },
    reset() { size = { w: 0, h: 0, fs: 0 }; slides = []; anchor = ""; at = -1; },
    render(l, page, version) {
      if (!media.matches || !build()) return;
      lastLights = l;
      // Where to be: the word being recited, else the page in view's first verse; only when that changes, so a
      // slide of the reader's own stays.
      let want: number, key: string;
      if (l.current) {
        const [s, a, w] = l.current.split(":").map(Number);
        key = l.current; want = slideFor(slides, d.index(s, a), w);
      } else {
        key = `p:${page}`; want = slideFor(slides, d.firstOf(page), 0);
      }
      if (key !== anchor) { anchor = key; goTo(want); }
      else if (at < 0) goTo(want);
      if (version !== drawn || page !== drawnPage) { for (const k of filled.keys()) paint(k, l); drawn = version; drawnPage = page; }
    },
  };
  // Turned sideways or back, or resized: back to the place (build() lays the slides out again for a new size).
  const again = () => { anchor = ""; at = -1; };
  media.addEventListener("change", again);
  addEventListener("resize", again);
  return api;
}
