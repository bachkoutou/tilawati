/**
 * Harakat and madd warnings (experimental, a setting). Tilawa reports memorization mistakes only, and its model's
 * last layer leans on the Quran text it expects. Its early layer (`inter1`) hears what was said: a fatha said for a
 * damma, a madd said short. Here the early layer's reading is lined up with the expected sounds of the words around
 * the reciter's place (Tilawa's reference, tilawa-atomic-v3), and three things are flagged, never blocking:
 *
 * - "haraka": a vowel inside a word heard as another short vowel (نَعْبَدُ for نَعْبُدُ, المستقَيم for المستقِيم).
 * - "madd": a long vowel heard short (الرَّحِمِ for الرَّحِيمِ).
 * - "added": a madd at a word's end that isn't there (صراطا for صراطَ, عليهمو for عليهم).
 *
 * A word's last short vowel (its case ending, i'rab) is dropped at a stop (waqf): it is judged only when it was said,
 * clearly as another vowel (فيهُ for فيهِ, أنزلُو for أنزلَ: a haraka), or as itself said long (صراطا: an added
 * madd). A madd there is judged (الرَّحِيم). The early layer must be clearly sure of what it heard, and clearly unsure
 * of the expected vowel.
 */
import { tuned } from "./tune";

export const TOKENS = "|ءبتثجحخدذرزسشصضطظعغفقكلمنهويںaiuAIU~";
const SHORT = "aiu";
const LONG = "AIU";
const VOWELS = SHORT + LONG;

/** What the early layer heard: one token per run of frames, with how sure it was of each vowel over the run. */
export interface EarlyToken {
  frame: number;
  tok: string;
  p: number;
  vowels: Partial<Record<string, number>>;
}

export interface Warning {
  /** Global word index (see Words). */
  word: number;
  kind: "haraka" | "madd" | "added";
  expected: string;
  heard: string;
  /** The word's sounds as expected, and as heard (the one vowel changed, or added): for the reciter's list. */
  expectedWord: string;
  heardWord: string;
}

/** The reference's words, in mushaf order: the sounds expected for each (no "|"). */
export interface Words {
  count: number;
  sounds(word: number): string | null;
  /** Whether the word's last vowel, short here (joined to the next word), is said long at a stop (أنا، إلا، في). */
  longAtStop?(word: number): boolean;
  /** An ayah's last word (as at a stop in the reference): the case ending said when going on, "a" / "i" / "u". */
  ending?(word: number): string | null;
}

/** Decodes the early layer's rows: per frame its likeliest token, blanks skipped, repeats merged. */
export function decodeEarly(h: { startFrame: number; nFrames: number; vocab: number; inter1?: ArrayLike<number> }, carry: { prev: number; open: EarlyToken | null }): EarlyToken[] {
  const out: EarlyToken[] = [];
  if (!h.inter1) {
    // A gap: what comes next is a new sound, whatever it is.
    carry.prev = -1;
    carry.open = null;
    return out;
  }
  for (let f = 0; f < h.nFrames; f++) {
    const row = f * h.vocab;
    let best = 0, bp = -Infinity;
    for (let c = 0; c < h.vocab; c++) if (h.inter1[row + c] > bp) { bp = h.inter1[row + c]; best = c; }
    if (best !== carry.prev) {
      carry.prev = best;
      carry.open = best === 0 ? null : { frame: h.startFrame + f, tok: TOKENS[best - 1], p: 0, vowels: {} };
      if (carry.open) out.push(carry.open);
    }
    const t = carry.open;
    if (!t) continue;
    t.p = Math.max(t.p, Math.exp(bp));
    for (const v of VOWELS) {
      const q = Math.exp(h.inter1[row + TOKENS.indexOf(v) + 1]);
      if (q > (t.vowels[v] ?? 0)) t.vowels[v] = q;
    }
  }
  return out;
}

/** How sure the early layer must be of the vowel it heard, and how unsure of the expected one. */
export const HEARD_MIN = tuned("orange.HEARD_MIN"); // 0.5 (test bench: src/tune.ts)
/** At the first lock of a take, how many words before it may be judged. */
const FIRST_BACK = 6;
export const EXPECTED_MAX = tuned("orange.EXPECTED_MAX"); // 0.25 (test bench: src/tune.ts)
/** A case ending said as another vowel: how sure (the end of a word is heard less clearly). */
export const LAST_MIN = tuned("orange.LAST_MIN"); // 0.6 (test bench: src/tune.ts)
/**
 * And how unsure of the right ending, inside an ayah: the model leans toward it, so a little more of it is let through
 * (يؤمنونُ heard with the right one at .27). At an ayah's end, heard less surely, the bar stays EXPECTED_MAX.
 */
export const LAST_EXPECTED_MAX = tuned("orange.LAST_EXPECTED_MAX"); // 0.3 (test bench: src/tune.ts)
/**
 * The same at the end of an ayah, going on into the next: the model hears an ending there less surely (it is tuned on
 * the stop), and only a vowel said at once after the consonant is taken (see ENDING_FRAMES).
 */
export const AYAH_END_MIN = tuned("orange.AYAH_END_MIN"); // 0.5 (test bench: src/tune.ts)
/** An added madd: how sure of the long vowel, and how unsure of the short one said long. */
export const ADDED_MIN = tuned("orange.ADDED_MIN"); // 0.5 (test bench: src/tune.ts)
export const ADDED_SHORT_MAX = tuned("orange.ADDED_SHORT_MAX"); // 0.5 (test bench: src/tune.ts)
/** How long a pause on a word before it is judged (ms). */
export const PAUSE_MS = tuned("orange.PAUSE_MS"); // 1200 (test bench: src/tune.ts)
/** And how long nothing has been said (40 ms frames). */
const SILENT_FRAMES = 12;
/** How far after a word's last consonant a vowel still belongs to it (40 ms frames). */
const AFTER_FRAMES = 10;
/** A case ending is said at once after its consonant (40 ms frames): later, it is the next word starting. */
const ENDING_FRAMES = 5;
/** A short vowel inside a word said long: how sure of the long one, and how unsure of the short one. */
export const INSIDE_MIN = tuned("orange.INSIDE_MIN"); // 0.6 (test bench: src/tune.ts)
export const INSIDE_SHORT_MAX = tuned("orange.INSIDE_SHORT_MAX"); // 0.3 (test bench: src/tune.ts)

/** `last`: the word's last short vowel, its case ending (see judgeLast). */
type Exp = { tok: string; word: number; judged: boolean; last: boolean; at: number };

/** Local alignment (Smith-Waterman): the best-matching stretch of the two, as pairs of indexes. */
function align(exp: Exp[], heard: EarlyToken[]): [number, number][] {
  const n = exp.length, m = heard.length;
  const score = (a: string, b: string) => {
    if (a === b) return 2;
    const va = VOWELS.includes(a), vb = VOWELS.includes(b);
    if (va && vb) return SHORT.indexOf(a.toLowerCase()) === SHORT.indexOf(b.toLowerCase()) ? 0 : -1;
    return -2;
  };
  const GAP = -1.5;
  const H = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  let bi = 0, bj = 0, bs = 0;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) {
      const s = Math.max(0, H[i - 1][j - 1] + score(exp[i - 1].tok, heard[j - 1].tok), H[i - 1][j] + GAP, H[i][j - 1] + GAP);
      H[i][j] = s;
      // Ties go to the later cell: a last vowel said differently (score 0) stays in the match, where it is judged.
      if (s > 0 && s >= bs) { bs = s; bi = i; bj = j; }
    }
  const pairs: [number, number][] = [];
  let i = bi, j = bj;
  while (i > 0 && j > 0 && H[i][j] > 0) {
    if (H[i][j] === H[i - 1][j - 1] + score(exp[i - 1].tok, heard[j - 1].tok)) { pairs.push([i - 1, j - 1]); i--; j--; }
    else if (H[i][j] === H[i - 1][j] + GAP) i--;
    else j--;
  }
  return pairs.reverse();
}

/** The vowels of a word, judged; its last short vowel is marked (it is dropped at a stop). */
function expected(words: Words, from: number, to: number): Exp[] {
  const out: Exp[] = [];
  for (let w = from; w <= to; w++) {
    const s = words.sounds(w);
    if (!s) continue;
    let last = -1;
    for (let k = 0; k < s.length; k++) if (VOWELS.includes(s[k])) last = k;
    for (let k = 0; k < s.length; k++) {
      // The case ending: a short vowel that ends the word (in عليهمْ the last vowel is inside the word).
      const finalShort = k === last && k === s.length - 1 && SHORT.includes(s[k]);
      out.push({ tok: s[k], word: w, judged: VOWELS.includes(s[k]) && !finalShort, last: finalShort, at: k });
    }
  }
  return out;
}

/**
 * Whether a word's case ending was said as another vowel: clearly heard, short or long (فيهُ for فيهِ, أنزلُو for
 * أنزلَ). Not heard at all is a stop (waqf); the same vowel said long is an added madd (see `added`).
 */
export function judgeLast(e: string, h: EarlyToken, min = LAST_MIN, rightMax = LAST_EXPECTED_MAX): boolean {
  if (!VOWELS.includes(h.tok) || h.tok.toLowerCase() === e || h.p < min) return false;
  return (h.vowels[e] ?? 0) < rightMax && (h.vowels[e.toUpperCase()] ?? 0) < rightMax;
}

/** Whether what the early layer heard for an expected vowel is a warning, and which kind. */
export function judge(e: string, h: EarlyToken): Warning["kind"] | null {
  if (!VOWELS.includes(h.tok) || h.tok === e || h.p < HEARD_MIN) return null;
  const pe = h.vowels[e] ?? 0;
  if (SHORT.includes(e) && SHORT.includes(h.tok)) return pe < EXPECTED_MAX ? "haraka" : null;
  if (LONG.includes(e) && h.tok === e.toLowerCase()) return pe < EXPECTED_MAX ? "madd" : null;
  // A madd said with another vowel altogether (المستقَيم): a wrong haraka.
  if (LONG.includes(e) && SHORT.includes(h.tok)) return pe < EXPECTED_MAX && (h.vowels[e.toLowerCase()] ?? 0) < EXPECTED_MAX ? "haraka" : null;
  return null;
}

/**
 * Follows a take: the early layer's tokens as they come, and each word Tilawa locks on. A word is judged as soon as
 * the reciter is on the next one, or once they have paused on it (a stop, waqf, at the end of an ayah), against the
 * early tokens heard since a little before the earliest word in play.
 */
export class HarakatWatch {
  private readonly heard: EarlyToken[] = [];
  /** Words up to this one are judged (or skipped). */
  private done = -1;
  /** Where the next stretch of early tokens starts: frames before it belong to judged words. */
  private from = 0;
  private last = -1;
  private lastMs = 0;
  /** How much had been heard when a pause last found nothing lined up (not tried again until there's more). */
  private triedAt = -1;
  /** Locks in a row that found nothing lined up past the words to judge. */
  private waits = 0;
  private readonly flagged = new Set<number>();
  /** The frame each word was locked at (the word's sounds come a little before). */
  private readonly locks = new Map<number, number>();

  constructor(private readonly words: Words, private readonly frameMs = 40) {}

  add(tokens: EarlyToken[]): void {
    this.heard.push(...tokens);
  }

  /** A locked word (global index) at this time. Returns new warnings for the words now behind the reciter. */
  lock(word: number, timeMs: number): Warning[] {
    if (word === this.last) return [];
    const prev = this.last;
    this.last = word;
    this.lastMs = timeMs;
    const frame = Math.floor(timeMs / this.frameMs);
    if (!this.locks.has(word)) this.locks.set(word, frame);
    // The first lock, going back (repeating) or jumping ahead: start over from here.
    if (prev < 0 || word <= this.done || word > prev + 3) {
      this.locks.clear();
      this.locks.set(word, frame);
      this.waits = 0;
      // The first lock: Tilawa found the place a few words in, and those words can still be judged.
      this.done = prev < 0 ? Math.max(-1, word - FIRST_BACK - 1) : word - 1;
      if (prev >= 0) this.from = Math.max(0, frame - 25);
      this.trim();
      return [];
    }
    return this.judge(word - 1, frame, false);
  }

  /**
   * Time going by with no new word: once the reciter has paused on the place for PAUSE_MS, the word they stopped on
   * is judged (they may be stopping at the end of an ayah, and the next lock can be a while).
   */
  settle(timeMs: number): Warning[] {
    if (this.last < 0 || this.last <= this.done || timeMs - this.lastMs < PAUSE_MS) return [];
    // A pause: nothing but word gaps heard for a while (a long madd is still being said).
    const frame = Math.floor(timeMs / this.frameMs);
    let k = this.heard.length - 1;
    while (k >= 0 && this.heard[k].tok === "|") k--;
    if (k < 0 || frame - this.heard[k].frame < SILENT_FRAMES) return [];
    // Tried at this pause already, and nothing new heard since.
    if (this.triedAt === this.heard.length) return [];
    return this.judge(this.last, frame, true);
  }

  /** The take is over: judges the words left, up to the last one locked. */
  finish(): Warning[] {
    if (this.last < 0) return [];
    const out = this.judge(this.last, Number.MAX_SAFE_INTEGER, true);
    this.last = -1;
    return out;
  }

  /**
   * Judges the words up to `until`, with what was heard up to `frame`. `end`: nothing comes after `until` yet (a
   * pause, the end of the take), so the sounds need only reach it.
   */
  private judge(until: number, frame: number, end: boolean): Warning[] {
    if (until <= this.done) return [];
    // Only where the sounds line up without a break up to the place (repeated phrases elsewhere can't match).
    const first = Math.max(this.done + 1, until - 10);
    // The words before `first` and after `until` give the alignment room on both sides.
    const exp = expected(this.words, Math.max(0, first - 2), Math.min(this.words.count - 1, until + 1));
    const stretch = this.heard.filter((t) => t.frame >= this.from && t.frame <= frame);
    const pairs = align(exp, stretch);
    const reached = pairs.length ? exp[pairs[pairs.length - 1][0]].word : -1;
    // Nothing heard yet past the word: wait for more (the next lock, a pause). A few words on and still nothing
    // lines up: what was said doesn't match here, those words are let go.
    if (!(reached > until || (end && reached === until))) {
      if (end) this.triedAt = this.heard.length;
      if (!end && ++this.waits > 3) { this.waits = 0; this.advance(until); }
      return [];
    }
    this.waits = 0;
    const out: Warning[] = [];
    // `at`: where in the word's sounds the heard vowel goes; `replace`: instead of the sound there (else added there).
    const flag = (word: number, kind: Warning["kind"], e: string, h: string, at: number, replace: boolean) => {
      if (word < first || word > until || this.flagged.has(word) || !tuned(`orange.${kind}`)) return;
      this.flagged.add(word);
      const s = this.words.sounds(word) ?? "";
      out.push({ word, kind, expected: e, heard: h, expectedWord: s, heardWord: s.slice(0, at) + h + s.slice(replace ? at + 1 : at) });
    };
    for (let k = 0; k < pairs.length; k++) {
      const [i, j] = pairs[k];
      const e = exp[i];
      if (e.judged) {
        const kind = judge(e.tok, stretch[j]);
        if (kind) flag(e.word, kind, e.tok, stretch[j].tok, e.at, true);
        // A short vowel inside the word said long (هودى for هُدى).
        else if (SHORT.includes(e.tok) && addedInside(stretch[j], e.tok)) flag(e.word, "added", e.tok, stretch[j].tok, e.at, true);
      }
      if (e.last || VOWELS.includes(e.tok)) continue;
      // A consonant: is the case ending (or the end of the word) next? What was heard right after it, at once, says
      // what the reciter said there; after a stop, the vowel they start again with (on ٱل…) isn't it.
      const next = exp[i + 1];
      const inWord = !!next && next.word === e.word;
      if (inWord && !next.last) continue;
      // The ending: the word's last short vowel; for an ayah's last word, the one said going on; "" for none (عليهمْ).
      const ending = inWord ? next.tok : this.words.ending?.(e.word) ?? "";
      // Heard after the consonant, up to what lines up with the next word (that is the next word's, not this one's).
      const nextJ = pairs[k + 1] && exp[pairs[k + 1][0]].word !== e.word ? pairs[k + 1][1] : stretch.length;
      if (!ending) {
        // Ending on a consonant: a madd said after it isn't there (عليهمو), even after a doubled sound.
        for (let x = j + 1; x < nextJ && stretch[x].tok !== "|" && stretch[x].frame - stretch[j].frame <= AFTER_FRAMES; x++)
          if (added(stretch[x], "")) { flag(e.word, "added", "", stretch[x].tok, e.at + 1, false); break; }
        continue;
      }
      // At once after the consonant, whatever the alignment did with it (it can take an ending for the next word's
      // vowel, its first consonant unmatched); a vowel to start again after a stop comes later than that.
      const h = stretch[j + 1];
      if (!h || h.frame - stretch[j].frame > ENDING_FRAMES) continue;
      if (added(h, ending)) {
        // صراطا; at an ayah's end, going on with يوقنونا. Not a word said long at a stop (إلا، ما).
        if (!this.words.longAtStop?.(e.word)) flag(e.word, "added", ending, h.tok, e.at + 1, inWord);
      } else if ((inWord ? judgeLast(ending, h) : judgeLast(ending, h, AYAH_END_MIN, EXPECTED_MAX))) flag(e.word, "haraka", ending, h.tok, e.at + 1, inWord);
    }
    this.advance(until);
    return out;
  }

  private advance(until: number) {
    this.done = until;
    // The next stretch starts a second before the first word still to judge was locked (a pause can come after it).
    // If the tracker skipped that word, the stretch stays where it was, so its sounds aren't lost.
    const next = this.locks.get(until + 1);
    if (next !== undefined) this.from = Math.max(0, next - 25);
    for (const w of this.locks.keys()) if (w <= until) this.locks.delete(w);
    this.trim();
  }

  /** Forgets what is well behind. */
  private trim() {
    const keep = this.from - 50;
    let k = 0;
    while (k < this.heard.length && this.heard[k].frame < keep) k++;
    if (k) this.heard.splice(0, k);
  }
}

/** Whether a short vowel inside a word was said long: clearly, and clearly not short (هودى for هُدى). */
function addedInside(h: EarlyToken, short: string): boolean {
  return h.tok === short.toUpperCase() && h.p >= INSIDE_MIN && (h.vowels[short] ?? 0) <= INSIDE_SHORT_MAX;
}

/**
 * Whether a heard token at a word's end is a madd that isn't there: a long vowel, clearly heard, where the word ends
 * on `short` (said long) or on a consonant (`short` empty: a vowel added after it).
 */
function added(h: EarlyToken, short: string): boolean {
  if (!LONG.includes(h.tok) || h.p < ADDED_MIN) return false;
  if (!short) return true;
  return h.tok.toLowerCase() === short && (h.vowels[short] ?? 0) < ADDED_SHORT_MAX;
}

/** The reference as served (phonemes.txt): the words in order, and the way between a word's place and its index. */
export interface Reference extends Words {
  index(surah: number, ayah: number, word: number): number;
  place(index: number): { surah: number; ayah: number; word: number } | null;
}

export function parseReference(text: string): Reference {
  const sounds: string[] = [];
  const long = new Set<number>();
  const endings = new Map<number, string>();
  const firstOf = new Map<string, number>();
  const where: [number, number, number][] = [];
  for (const line of text.split("\n")) {
    const tab = line.indexOf("\t");
    if (tab < 0) continue;
    const key = line.slice(0, tab);
    const [s, a] = key.split(":").map(Number);
    firstOf.set(key, sounds.length);
    line.slice(tab + 1).split("|").forEach((p, i) => {
      const m = /^(.*?)(\+?)(?:=([aiu]))?$/.exec(p)!;
      if (m[2]) long.add(sounds.length);
      if (m[3]) endings.set(sounds.length, m[3]);
      sounds.push(m[1]);
      where.push([s, a, i + 1]);
    });
  }
  return {
    count: sounds.length,
    sounds: (i) => sounds[i] ?? null,
    longAtStop: (i) => long.has(i),
    ending: (i) => endings.get(i) ?? null,
    index: (s, a, w) => { const f = firstOf.get(`${s}:${a}`); return f === undefined ? -1 : f + w - 1; },
    place: (i) => { const p = where[i]; return p ? { surah: p[0], ayah: p[1], word: p[2] } : null; },
  };
}
