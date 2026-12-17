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
export function packSlides(total: number, words: (i: number) => number, surahStart: (i: number) => boolean, max: number, head = 0): Segment[][] {
  const slides: Segment[][] = [];
  let cur: Segment[] = [], n = 0;
  const flush = () => { if (cur.length) slides.push(cur); cur = []; n = 0; };
  for (let i = 0; i < total; i++) {
    const w = Math.max(1, words(i));
    if (surahStart(i)) { flush(); n = head; } // a surah's title and basmala take room too
    // Too long for one slide, or, opening a surah, too long beside its title and basmala: split evenly.
    if (w > max || (!cur.length && n > 0 && n + w > max)) {
      const lead = cur.length ? 0 : n; // the title's room, on the slide a surah opens
      flush();
      const parts = Math.ceil((w + lead) / max), size = Math.ceil((w + lead) / parts);
      for (let from = 0, first = true; from < w; first = false) {
        const to = Math.min(w, from + Math.max(1, first ? size - lead : size));
        slides.push([{ i, from, to }]);
        from = to;
      }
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

/** The letters' size and the words a slide holds, for a screen held sideways (its long side across). */
export function plan(sw: number, sh: number, padX = 64, padY = 72): { fs: number; max: number } {
  const w = Math.max(sw, sh), h = Math.min(sw, sh);
  const fs = Math.round(Math.max(28, Math.min(64, h * 0.12)));
  return { fs, max: wordsFit(w - padX, h - padY, fs) };
}

/** The word is the last one on its slide: the next slide comes up a moment later (see AHEAD_MS). */
export function endsSlide(slides: Segment[][], k: number, i: number, w: number): boolean {
  const last = slides[k]?.[slides[k].length - 1];
  return !!last && last.i === i && w === last.to - 1;
}

/** How long the last word on a slide stays before the next slide comes up: time to say it (the user, 2026-12-17: it
 * slid only once the next word was heard, after the reader had already read on). */
const AHEAD_MS = 300;
/** Slides kept in the document on each side of the one in view. */
const WINDOW = 8;
/** The window moves once the slide in view is this near its edge. */
const EDGE = 4;

export interface VerseStrip {
  /** Shown (the phone is sideways): builds the slides the first time and on a new size. */
  readonly on: boolean;
  /** Draws what the take has lit, and goes to the word being recited (or the page in view's first verse). */
  render(l: Lights, page: number, version: number): void;
  /** The full text has come: the slides are packed again if its words differ. */
  reset(): void;
  /** Packed ahead, while the phone is still upright, so turning it shows the verses at once. */
  prepare(): void;
  /** The verse the app opened (null: none, the page in view's first). */
  target(i: number | null): void;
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
  /** The text is loaded (until then the verses' words aren't known: nothing is packed). */
  ready: () => boolean;
  wantText: () => void;
  /** The reader draws again (render runs): after a touch, what waited for it. */
  wake: () => void;
  /** A take is under way (the page turns ahead only then too). */
  reading: () => boolean;
};

export function createVerseStrip(d: Deps): VerseStrip {
  const strip = document.createElement("div");
  strip.className = "verse-strip";
  strip.dir = "rtl";
  strip.setAttribute("aria-hidden", "true"); // a copy of what the page says: the page (only hidden from the eye) stays for assistive technology
  const track = document.createElement("div");
  track.className = "verse-track";
  strip.append(track);
  d.root.append(strip);

  const media = matchMedia(d.query);
  let slides: Segment[][] = [];
  // Only the slides around the one in view are in the document (a few, not thousands: turning the phone lays out at
  // once); two spacers hold the others' room, so the track scrolls as if all were there.
  let els = new Map<number, HTMLElement>();
  const before = document.createElement("div"), after = document.createElement("div");
  before.className = after.className = "verse-spacer";
  let win = [-1, -1];
  let filled = new Map<number, HTMLElement[]>(); // slide → its word spans
  const size = { fs: 0 };
  let packed = 0; // the words a slide was packed for (0: not yet)
  let at = -1; // the slide in view
  let anchor = ""; // what the strip last went to: a word ("s:a:w") or a page ("p:n")
  let drawn = -1, drawnPage = -1, lastLights: Lights | null = null;
  let askedAt = -Infinity; // when the text was last asked for (asked again if it hasn't come)
  let held: string | null = null; // the word being recited when the reader slid away: the strip stays until the next
  let aheadTimer = 0;
  let target: number | null = null; // the verse the app opened (a mistake from the sessions, the index)
  let pendingReset = false; // the text came during a slide: applied once it has settled
  let resized = false; // a browser's bars came or went: back to the same slide at the new width

  /** The slides for `max` words each; a surah's first keeps about a line for its title and basmala. */
  const packing = (max: number) => packSlides(d.total, (i) => d.wordsOf(i)?.length ?? 1, (i) => d.ref(i)[1] === 1, max, Math.ceil(max / 3));
  /** A slide's margins as the CSS gives them (a notch's side included). */
  const probe = document.createElement("div");
  probe.className = "verse-slide";
  probe.style.cssText = "position: absolute; visibility: hidden; pointer-events: none;";
  strip.append(probe);
  function padding() {
    const cs = getComputedStyle(probe), px = (v: string) => parseFloat(v) || 0;
    return { x: px(cs.paddingLeft) + px(cs.paddingRight), y: px(cs.paddingTop) + px(cs.paddingBottom) };
  }
  /** Packs the slides for `max` words each, and makes their (empty) places. */
  function pack(max: number) {
    slides = packing(max);
    clearTimeout(aheadTimer); // its slide was the old packing's
    track.replaceChildren(); // the slides packed before go, spacers too (put back by windowAround)
    els = new Map();
    filled = new Map();
    win = [-1, -1];
    at = -1; anchor = ""; drawn = -1; packed = max; held = null;
    windowAround(0);
  }
  function sized(fs: number) {
    if (fs === size.fs) return;
    size.fs = fs;
    strip.style.setProperty("--verse-size", `${fs}px`);
    for (const k of [...filled.keys()]) { el(k).replaceChildren(); filled.delete(k); } // filled again at this size
    if (at >= 0) around();
  }
  function build() {
    const r = d.root.getBoundingClientRect(); // the strip's own box (inset 0), measured while it's still hidden
    if (!r.width || !r.height) return false;
    if (!d.ready()) { if (performance.now() - askedAt > 5000) { askedAt = performance.now(); d.wantText(); } strip.classList.remove("ready"); return false; }
    strip.classList.add("ready");
    const pad = padding();
    const p = plan(r.width, r.height, pad.x, pad.y);
    sized(p.fs);
    // Prepared for a size close to this one (a browser's bars): kept, a long slide's letters shrink to fit.
    if (!packed || Math.abs(packed - p.max) > Math.max(2, packed * 0.2)) pack(p.max);
    return true;
  }

  function el(k: number): HTMLElement {
    let e = els.get(k);
    if (!e) { e = document.createElement("div"); e.className = "verse-slide"; els.set(k, e); }
    return e;
  }
  /** The slides from c - WINDOW to c + WINDOW in the document, the spacers holding the rest's room. Moved only near
   * its edges, and only at them: the slide in view stays in the document (taken out, the browser would snap to another,
   * and that move start the next: the user's report, 2026-12-17). */
  function windowAround(c: number) {
    const n = slides.length, k0 = Math.max(0, c - WINDOW), k1 = Math.min(n - 1, c + WINDOW);
    // Grown under the finger (grow): trimmed back around the slide in view.
    const wide = win[1] - win[0] > 2 * WINDOW;
    if (win[0] >= 0 && c >= win[0] && c <= win[1]) {
      if (!wide && c - win[0] >= EDGE && win[1] - c >= EDGE) return;
      if (!wide && c - win[0] >= EDGE && win[1] === n - 1) return; // the Quran's end: nothing more to add
      if (!wide && win[1] - c >= EDGE && win[0] === 0) return;
    }
    if (win[0] === k0 && win[1] === k1) return;
    const [o0, o1] = win;
    const overlap = o0 >= 0 && k0 <= o1 && k1 >= o0;
    before.style.flexBasis = `${k0 * 100}%`;
    after.style.flexBasis = `${Math.max(0, n - 1 - k1) * 100}%`;
    if (!overlap) {
      // A jump (the app's): all anew, the scroll to it follows.
      for (const e of els.values()) e.remove();
      els = new Map(); filled = new Map();
      const kept: HTMLElement[] = [];
      for (let k = k0; k <= k1; k++) kept.push(el(k));
      if (!before.isConnected) track.append(before, after);
      after.before(...kept);
    } else {
      for (const [k, e] of [...els]) if (k < k0 || k > k1) { e.remove(); els.delete(k); filled.delete(k); }
      for (let k = o0 - 1; k >= k0; k--) before.after(el(k)); // earlier slides, each just after the first spacer
      for (let k = o1 + 1; k <= k1; k++) after.before(el(k));
    }
    win = [k0, k1];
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
    const e = el(k);
    e.replaceChildren(box);
    filled.set(k, spans);
    // Too long for the slide at this size (long words): smaller letters, never cut.
    const cs = getComputedStyle(e), room = e.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    let scale = 1;
    while (box.scrollHeight > room && scale > 0.45) box.style.fontSize = `${(scale -= 0.06) * size.fs}px`;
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
    handled = false; // the app's move
    windowAround(k);
    track.scrollTo({ left: -k * slideW(), behavior: (far ? "instant" : "smooth") as ScrollBehavior });
    around();
  }
  /** A slide's exact width: fractional on many Android phones (rounded, the error would add up over thousands). */
  const slideW = () => track.getBoundingClientRect().width || 1;
  const scrolled = () => Math.min(slides.length - 1, Math.round(Math.abs(track.scrollLeft) / slideW()));
  function around() {
    windowAround(at);
    for (let k = at - 3; k <= at + 3; k++) { fill(k); if (lastLights) paint(k, lastLights); }
  }

  // The reader's finger (or wheel) since the last stop: only then is a move the reader's.
  let handled = false;
  let touching = false; // a finger is on the strip: nothing is settled until it lifts
  // Followed by its touches: the browsers cancel the pointer once they take a slide over (Android, Safari).
  // Lifted, the slide is still the finger's until it has settled (a word heard meanwhile waits).
  let lifted = false;
  let lastTouch = 0; // the finger's last sign: silent for 3 s, its touch is given up
  track.addEventListener("touchstart", () => { handled = true; touching = true; lifted = false; lastTouch = performance.now(); }, { passive: true });
  track.addEventListener("touchmove", () => { lastTouch = performance.now(); }, { passive: true });
  // A touch whose end never comes (the app sent away mid-touch): given up, so the strip follows again.
  addEventListener("visibilitychange", () => { if (document.hidden) { touching = lifted = false; } });
  // Heard on the window: a slide rebuilt under the finger would keep its touchend from the track.
  // Only the last finger lifting ends the touch (a pinch, or a finger resting while another slides).
  for (const t of ["touchend", "touchcancel"]) addEventListener(t, (e) => { if (touching && (e as TouchEvent).touches.length === 0) { lifted = true; arm(); } }, { passive: true });
  track.addEventListener("pointerdown", () => { handled = true; });
  track.addEventListener("wheel", () => { handled = true; }, { passive: true }); // a wheel is no finger: nothing to wait for
  /** Back to the slide in view, at once: a move the reader didn't make. */
  function restore() {
    handled = false;
    track.scrollTo({ left: -at * slideW(), behavior: "instant" as ScrollBehavior });
  }
  let settleTimer = 0;
  /** The slide in view, once the strip has stopped (and the finger has lifted). */
  function arm() {
    clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      if (touching && !lifted && performance.now() - lastTouch < 3000) return arm();
      const wasTouch = touching;
      touching = lifted = false;
      const k = scrolled();
      if (k === at || at < 0) handled = false;
      else if (!handled) restore();
      else {
        handled = false;
        at = k;
        around();
        // The finger's slide (handled): the page turns under it, and the strip stays where the reader put it.
        target = null; // the reader's own place now
        const p = d.pageOf(slides[k][0].i);
        anchor = `p:${p}`;
        held = lastLights?.current ?? null;
        d.onView(p);
      }
      if (pendingReset) { pendingReset = false; api.reset(); }
      if (wasTouch) d.wake(); // what waited for the finger: moved and painted now
    }, 120);
  }
  /** The slides around the one passing under the finger, written as it slides (never a blank slide). */
  /** The window grown ahead of the slide under the finger: slides only added (the one in view stays), so a run of
   * swipes never reaches the spacers; trimmed once settled (around). */
  function grow(c: number) {
    const n = slides.length;
    if (win[0] < 0) return;
    const hi = Math.min(n - 1, c + WINDOW), lo = Math.max(0, c - WINDOW);
    if (c + EDGE > win[1] && hi > win[1]) {
      for (let k = win[1] + 1; k <= hi; k++) after.before(el(k));
      after.style.flexBasis = `${Math.max(0, n - 1 - hi) * 100}%`;
      win = [win[0], hi];
    }
    if (c - EDGE < win[0] && lo < win[0]) {
      for (let k = win[0] - 1; k >= lo; k--) before.after(el(k));
      before.style.flexBasis = `${lo * 100}%`;
      win = [lo, win[1]];
    }
  }
  function ahead(c: number) { grow(c); for (let k = c - 3; k <= c + 3; k++) if (els.has(k) && !filled.has(k)) { fill(k); if (lastLights) paint(k, lastLights); } }
  track.addEventListener("scroll", () => { ahead(scrolled()); arm(); }, { passive: true });

  // A tap (not a slide) shows or hides the app's bars, as on the page.
  let press: { x: number; y: number; t: number } | null = null;
  track.addEventListener("pointerdown", (e) => { press = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  track.addEventListener("pointerup", (e) => {
    const p = press; press = null;
    if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10 || performance.now() - p.t > 500) return;
    handled = false; // a tap: no slide of the finger's
    d.onTap();
  });

  const api: VerseStrip = {
    get on() { return media.matches; },
    reset() {
      if (touching) { pendingReset = true; return; }
      // Packed on the text's lines: the same words, nothing moves; otherwise packed again.
      if (!packed) return;
      const again = packing(packed);
      if (JSON.stringify(again) !== JSON.stringify(slides)) {
        // Packed again: back to the verse that was in view, the reader's own slide kept.
        const keep = at >= 0 ? slides[at][0] : null, was = { anchor, held };
        pack(packed);
        if (keep) { goTo(slideFor(slides, keep.i, keep.from)); anchor = was.anchor; held = was.held; }
      } else {
        // The same slides: written again in the text's own words.
        for (const k of [...filled.keys()]) { el(k).replaceChildren(); filled.delete(k); }
        if (at >= 0) around();
      }
    },
    target(i) { target = i; },
    prepare() {
      if (packed || !d.ready()) return;
      const p = plan(screen.width, screen.height);
      sized(p.fs);
      pack(p.max);
    },
    render(l, page, version) {
      // A finger on the strip: nothing is rebuilt or moved under it (painted again once the slide has settled).
      if (!media.matches || touching || !build()) { if (touching && slides.length) lastLights = l; return; }
      lastLights = l;
      // Where to be: the word being recited, else the page in view's first verse; only when that changes, so a
      // slide of the reader's own stays.
      let want: number, key: string, last = false;
      if (l.current) {
        const [s, a, w] = l.current.split(":").map(Number), i = d.index(s, a);
        key = l.current; want = slideFor(slides, i, w); last = endsSlide(slides, want, i, w);
      } else if (target !== null) {
        key = `t:${target}`; want = slideFor(slides, target, 0);
      } else {
        key = `p:${page}`; want = slideFor(slides, d.firstOf(page), 0);
      }
      // No word recited any more (a pause, a take ended): the slide stays while it shows that page or what was lit.
      const stays = !l.current && at >= 0 && (target !== null ? slides[at].some((g) => g.i === target)
        : slides[at].some((g) => d.pageOf(g.i) === page || l.lits.has(d.ref(g.i).join(":"))));
      if (!touching && resized && at >= 0) { resized = false; around(); restore(); }
      if (touching) { /* the finger's: the app's moves wait */ }
      else if (at < 0) { anchor = key; held = null; goTo(want); }
      else if (key !== anchor && stays) anchor = key;
      else if (l.current && l.current === held && !l.marks.has(l.current) && !l.warns.has(l.current)) { /* the reader's own slide stays */ }
      else if (key !== anchor) {
        anchor = key; held = null; goTo(want);
        clearTimeout(aheadTimer);
        // The last word on the screen: the next verses come up as it is said.
        if (last && want + 1 < slides.length) aheadTimer = window.setTimeout(() => { if (touching) return; // the finger's
          if (anchor === key && d.reading() && !lastLights?.marks.has(key) && !lastLights?.warns.has(key)) goTo(want + 1); }, AHEAD_MS);
      }
      // Slid ahead, then a mistake or a warning on the word: back to it, so it shows.
      else if (want !== at && l.current && l.current !== held && (l.marks.has(l.current) || l.warns.has(l.current))) goTo(want);
      if (version !== drawn || page !== drawnPage) { for (const k of filled.keys()) paint(k, l); drawn = version; drawnPage = page; }
    },
  };
  // Turned sideways or back, or resized: back to the place (build() lays the slides out again for a new size).
  const again = () => { anchor = ""; at = -1; held = null; touching = lifted = resized = false; };
  media.addEventListener("change", again);
  addEventListener("resize", () => { resized = true; });
  return api;
}
