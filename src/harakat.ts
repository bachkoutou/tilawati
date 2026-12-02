/**
 * Harakat and madd warnings (experimental, a setting). Tilawa reports memorization mistakes only, and its model's
 * last layer leans on the Quran text it expects. Its early layer (`inter1`) hears what was said: a fatha said for a
 * damma, a madd said short. Here the early layer's reading is lined up with the expected sounds of the words around
 * the reciter's place (Tilawa's reference, tilawa-atomic-v3), and two things are flagged, never blocking:
 *
 * - "haraka": a vowel inside a word heard as another short vowel (نَعْبَدُ for نَعْبُدُ, المستقَيم for المستقِيم).
 * - "madd": a long vowel heard short (الرَّحِمِ for الرَّحِيمِ).
 *
 * A word's last short vowel is never judged: stopping on a word (waqf) or joining it drops or changes it (case
 * endings, tanween). A madd there is (الرَّحِيم). The early
 * layer must be clearly sure of what it heard, and clearly unsure of the expected vowel.
 */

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
  kind: "haraka" | "madd";
  expected: string;
  heard: string;
}

/** The reference's words, in mushaf order: the sounds expected for each (no "|"). */
export interface Words {
  count: number;
  sounds(word: number): string | null;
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
export const HEARD_MIN = 0.5;
/** At the first lock of a take, how many words before it may be judged. */
const FIRST_BACK = 6;
export const EXPECTED_MAX = 0.25;

type Exp = { tok: string; word: number; judged: boolean };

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
      if (s > bs) { bs = s; bi = i; bj = j; }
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

/** The vowels of a word that are judged: all but a short vowel at its end. */
function expected(words: Words, from: number, to: number): Exp[] {
  const out: Exp[] = [];
  for (let w = from; w <= to; w++) {
    const s = words.sounds(w);
    if (!s) continue;
    let last = -1;
    for (let k = 0; k < s.length; k++) if (VOWELS.includes(s[k])) last = k;
    for (let k = 0; k < s.length; k++) out.push({ tok: s[k], word: w, judged: VOWELS.includes(s[k]) && !(k === last && SHORT.includes(s[k])) });
  }
  return out;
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
 * Follows a take: the early layer's tokens as they come, and each word Tilawa locks on. Words are judged once the
 * reciter is two words past them, against the early tokens heard since a little before the earliest word in play.
 */
export class HarakatWatch {
  private readonly heard: EarlyToken[] = [];
  /** Words up to this one are judged (or skipped). */
  private done = -1;
  /** Where the next stretch of early tokens starts: frames before it belong to judged words. */
  private from = 0;
  private last = -1;
  private readonly flagged = new Set<number>();
  /** The frame each word was locked at (the word's sounds come a little before). */
  private readonly locks = new Map<number, number>();

  constructor(private readonly words: Words, private readonly frameMs = 40) {}

  add(tokens: EarlyToken[]): void {
    this.heard.push(...tokens);
  }

  /** A locked word (global index) at this time. Returns new warnings for words now behind the reciter. */
  lock(word: number, timeMs: number): Warning[] {
    return this.judgeUpTo(word, timeMs, false);
  }

  private judgeUpTo(word: number, timeMs: number, end: boolean): Warning[] {
    if (word === this.last) return [];
    const prev = this.last;
    this.last = word;
    const frame = Math.floor(timeMs / this.frameMs);
    if (!this.locks.has(word)) this.locks.set(word, frame);
    // Went back (repeating) or jumped ahead: start over from here.
    if (word <= this.done || (prev >= 0 && word > prev + 3)) {
      this.locks.clear();
      this.locks.set(word, frame);
      this.done = word - 1;
      this.from = Math.max(0, frame - 25);
      this.trim();
      return [];
    }
    const until = word - 2; // the last word to judge now
    if (until <= this.done) return [];
    // The first lock: Tilawa found the place a few words in. Only those few words before it are judged, and only
    // where the sounds line up without a break up to the place (repeated phrases elsewhere in the ayah can't match).
    const first = prev < 0 ? Math.max(0, word - FIRST_BACK) : Math.max(this.done + 1, until - 10);
    // The words before `first` and around `word` give the alignment room on both sides.
    const exp = expected(this.words, Math.max(0, first - 2), Math.min(this.words.count - 1, word));
    const stretch = this.heard.filter((t) => t.frame >= this.from && t.frame <= frame);
    const out: Warning[] = [];
    const pairs = align(exp, stretch);
    // The stretch that matched must reach past the words judged, up to where the reciter is: otherwise it matched
    // something else (a phrase that repeats), and nothing is judged.
    const reached = pairs.length ? exp[pairs[pairs.length - 1][0]].word : -1;
    // At the end of the take, the last word is the place itself.
    for (const [i, j] of reached > until || (end && reached === until) ? pairs : []) {
      const e = exp[i];
      if (!e.judged || e.word < first || e.word > until || this.flagged.has(e.word)) continue;
      const kind = judge(e.tok, stretch[j]);
      if (!kind) continue;
      this.flagged.add(e.word);
      out.push({ word: e.word, kind, expected: e.tok, heard: stretch[j].tok });
    }
    this.done = until;
    // The next stretch starts a second before the first word still to judge was locked (a pause can come after it).
    // If the tracker skipped that word, the stretch stays where it was, so its sounds aren't lost.
    const next = this.locks.get(until + 1);
    if (next !== undefined) this.from = Math.max(0, next - 25);
    for (const w of this.locks.keys()) if (w <= until) this.locks.delete(w);
    this.trim();
    return out;
  }

  /** The take is over: judges the words left, up to the last one locked. */
  finish(): Warning[] {
    if (this.last < 0) return [];
    const last = this.last;
    this.last = -1;
    return this.judgeUpTo(last + 2, Number.MAX_SAFE_INTEGER / 2, true);
  }

  /** Forgets what is well behind. */
  private trim() {
    const keep = this.from - 50;
    let k = 0;
    while (k < this.heard.length && this.heard[k].frame < keep) k++;
    if (k) this.heard.splice(0, k);
  }
}

/** The reference as served (phonemes.txt): the words in order, and the way between a word's place and its index. */
export interface Reference extends Words {
  index(surah: number, ayah: number, word: number): number;
  place(index: number): { surah: number; ayah: number; word: number } | null;
}

export function parseReference(text: string): Reference {
  const sounds: string[] = [];
  const firstOf = new Map<string, number>();
  const where: [number, number, number][] = [];
  for (const line of text.split("\n")) {
    const tab = line.indexOf("\t");
    if (tab < 0) continue;
    const key = line.slice(0, tab);
    const [s, a] = key.split(":").map(Number);
    firstOf.set(key, sounds.length);
    line.slice(tab + 1).split("|").forEach((p, i) => { sounds.push(p); where.push([s, a, i + 1]); });
  }
  return {
    count: sounds.length,
    sounds: (i) => sounds[i] ?? null,
    index: (s, a, w) => { const f = firstOf.get(`${s}:${a}`); return f === undefined ? -1 : f + w - 1; },
    place: (i) => { const p = where[i]; return p ? { surah: p[0], ayah: p[1], word: p[2] } : null; },
  };
}
