/**
 * Tilawati: the madds a Hafs habit shortens in a Warsh recitation, timed (the user's request, 2026-12-07).
 *
 * The model hears a long vowel, not its length, so length is timed: the words around each word are aligned on the
 * 20 ms timing head (CTC Viterbi, a filler before and after), and a madd's frames (from its start to the next sound's)
 * are counted in the reciter's own short vowels (the median of the take's short vowels inside words).
 *
 * Measured on Al-Jazaery (Warsh) against Minshawy and Husary (Hafs), 2026-12-07:
 * - leen before a hamza («شَيْءٍ»): Warsh 4.0 short vowels, Hafs 1.0-1.2; under 2: 93% of Hafs caught, 0% of Warsh.
 *   Orange, word by word.
 * - munfasil («بِمَآ أُنزِلَ»): Warsh 14.7, Hafs 8.8, but word by word too close (half the Hafs ones caught would flag 9%
 *   of the Warsh ones). Judged over the recitation: its median, once there are enough.
 * - muttasil and badal: not apart; not judged.
 * The sites come from Riwayat's madd-sites.json (tools/madd_sites.py), from our reference's madd marks.
 */
import type { WordAt } from "./riwayah-check";
import { tuned } from "./tune";

const TOKENS = "|ءبتثجحخدذرزسشصضطظعغفقكلمنهويںaiuAIU~";
const VOCAB = 38;
const BOUNDARY = 1;
const NEG = -1e18;
/** Aux frames of 20 ms. */
const FRAME_MS = 20;
/** Frames (of 20 ms: 100 = 2 s) the window starts before its first lock (the word was said before the lock). */
const BEFORE_FRAMES = 100;
/** What the filler (the audio around the words) pays per frame below that frame's best: labels claim what they match. */
const FILLER_COST = 0.1;
const PAUSE_MS = 1200;

export const LEEN_MIN = tuned("madd.LEEN_MIN");
export const MUNFASIL_MIN = tuned("madd.MUNFASIL_MIN");
export const MUNFASIL_COUNT = tuned("madd.MUNFASIL_COUNT");

export type Site = [number, "l" | "m"];
/** "surah:ayah" → [the ayah's sounds, words split by "|"; the sites: index in those sounds, kind]. */
export type MaddAyahs = Record<string, [string, Site[]]>;
export interface MaddFound { location: WordAt; kind: "leen"; ratio: number }

const idOf = (c: string) => TOKENS.indexOf(c) + 1;

/**
 * For each label, the frames from its first frame to the next sound's first (a word boundary skipped), or its own
 * frames when nothing follows; -1 if not aligned. CTC Viterbi over the rows, with a filler before and after the labels
 * that costs each frame its own best (the audio around the words).
 */
export function spans(frames: Float64Array[], labels: number[]): number[] {
  const L = labels.length, n = 2 * L + 1, S = n + 2, T = frames.length;
  const ext = new Int32Array(n);
  for (let i = 0; i < L; i++) ext[2 * i + 1] = labels[i];
  const from = new Int16Array(T * S);
  let prev = new Float64Array(S).fill(NEG), cur = new Float64Array(S);
  for (let t = 0; t < T; t++) {
    const r = frames[t];
    let top = NEG;
    for (let c = 0; c < r.length; c++) if (r[c] > top) top = r[c];
    for (let s = 0; s < S; s++) {
      let b = NEG, at = s;
      if (t === 0) {
        b = s === 0 || s === 1 || s === 2 ? 0 : NEG;
      } else if (s === 0) {
        b = prev[0];
      } else if (s === S - 1) {
        b = prev[s];
        if (prev[n] > b) { b = prev[n]; at = n; }
        if (n - 1 >= 1 && prev[n - 1] > b) { b = prev[n - 1]; at = n - 1; }
      } else {
        const j = s - 1;
        b = prev[s];
        if (prev[s - 1] > b) { b = prev[s - 1]; at = s - 1; }
        const skip = j >= 2 ? ext[j] !== 0 && ext[j] !== ext[j - 2] : j === 1;
        if (skip && s - 2 >= 0 && prev[s - 2] > b) { b = prev[s - 2]; at = s - 2; }
      }
      const emit = s === 0 || s === S - 1 ? top - FILLER_COST : r[ext[s - 1]];
      cur[s] = b <= NEG / 2 ? NEG : b + emit;
      from[t * S + s] = at;
    }
    [prev, cur] = [cur, prev];
  }
  let s = [n, n - 1, S - 1].reduce((a, b) => (prev[b] > prev[a] ? b : a));
  const start = new Array<number>(L).fill(-1), count = new Array<number>(L).fill(0);
  for (let t = T - 1; t >= 0; t--) {
    const j = s - 1;
    if (s >= 1 && s <= n && j % 2 === 1) {
      const i = (j - 1) / 2;
      count[i]++;
      start[i] = t;
    }
    s = from[t * S + s];
  }
  return labels.map((_, i) => {
    if (start[i] < 0) return -1;
    let k = i + 1;
    while (k < L && labels[k] === BOUNDARY) k++;
    return k < L && start[k] >= 0 ? start[k] - start[i] : count[i];
  });
}

const median = (xs: number[]) => {
  const v = [...xs].sort((a, b) => a - b);
  return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : NaN;
};

/** Follows a take: timing rows in, each word judged once the reciter is two words past it (or pauses, or stops). */
export class MaddWatch {
  private readonly rows = new Map<number, Float64Array>();
  private readonly shorts: number[] = [];
  /** The munfasil madds timed so far, in short vowels. */
  readonly munfasil: number[] = [];
  private ayah = "";
  private surah = 0;
  private ayahNo = 0;
  private readonly locks = new Map<number, number>();
  /** Words timed in this take ("surah:ayah:word"): a passage recited again is not counted again. */
  private readonly judged = new Set<string>();
  private judgedTo = 0;
  private lastWord = 0;
  private lastMs = 0;
  private heardTo = 0;
  /** For the bench's diagnostic report: every site timed ("surah:ayah:word", "l" or "m", length in short vowels). */
  onSite?: (key: string, kind: "l" | "m", ratio: number) => void;
  private readonly leenMin: number;
  private readonly minShorts: number;

  constructor(private readonly ayahs: MaddAyahs, o: { leenMin?: number; minShorts?: number } = {}) {
    this.leenMin = o.leenMin ?? LEEN_MIN;
    this.minShorts = o.minShorts ?? 8;
  }

  addTiming(h: { vocab: number; aux?: { startFrame: number; nFrames: number; timing?: ArrayLike<number> } }): void {
    const a = h.aux;
    if (!a?.timing) return;
    const v = Math.round(a.timing.length / Math.max(1, a.nFrames)) || h.vocab;
    for (let f = 0; f < a.nFrames; f++) {
      const row = new Float64Array(VOCAB);
      for (let c = 0; c < VOCAB; c++) row[c] = c < v ? a.timing[f * v + c] : NEG;
      this.rows.set(a.startFrame + f, row);
    }
    this.heardTo = Math.max(this.heardTo, a.startFrame + a.nFrames);
  }

  lock(at: WordAt, timeMs: number): MaddFound[] {
    const frame = Math.floor(timeMs / FRAME_MS);
    this.lastMs = timeMs;
    const out: MaddFound[] = [];
    const key = `${at.surah}:${at.ayah}`;
    if (key !== this.ayah) {
      out.push(...this.judgeTo(this.reached(), frame));
      this.ayah = key;
      this.surah = at.surah;
      this.ayahNo = at.ayah;
      this.locks.clear();
      this.judgedTo = 0;
      this.lastWord = 0;
    }
    if (!this.locks.has(at.word)) this.locks.set(at.word, frame);
    this.lastWord = Math.max(this.lastWord, at.word);
    out.push(...this.judgeTo(at.word - 2, frame));
    return out;
  }

  /** After a pause, the words before the last one reached (the last one waits: its munfasil needs the next word). */
  settle(timeMs: number): MaddFound[] {
    if (timeMs - this.lastMs < PAUSE_MS) return [];
    return this.judgeTo(this.lastWord - 1, Math.floor(timeMs / FRAME_MS));
  }

  /** The take is over. */
  finish(timeMs = Infinity): MaddFound[] {
    const out = this.judgeTo(this.reached(), Math.min(this.heardTo, Math.floor(timeMs / FRAME_MS)));
    this.ayah = "";
    this.lastWord = this.judgedTo = 0;
    return out;
  }

  /** Munfasil over the recitation: its median in short vowels, and whether it is short of Warsh's; null if too few. */
  summary(o: { minCount?: number; min?: number } = {}): { count: number; median: number; short: boolean } | null {
    const n = this.munfasil.length;
    if (n < (o.minCount ?? MUNFASIL_COUNT)) return null;
    const m = median(this.munfasil);
    return { count: n, median: m, short: m < (o.min ?? MUNFASIL_MIN) };
  }

  /** Leaving the ayah or stopping: the words passed; the last one reached too only if it ends the ayah (else its
   * window would hold the next word, never said). */
  private reached(): number {
    const entry = this.ayahs[this.ayah];
    const words = entry ? entry[0].split("|").length : 0;
    return this.lastWord === words ? this.lastWord : this.lastWord - 1;
  }

  private judgeTo(last: number, end: number): MaddFound[] {
    const out: MaddFound[] = [];
    for (let w = this.judgedTo + 1; w <= last; w++) {
      const k = `${this.ayah}:${w}`;
      // Only a word the reciter was followed through (a lock on it or just before), once per take.
      if (this.judged.has(k) || ![w - 2, w - 1, w].some((x) => this.locks.has(x))) continue;
      this.judged.add(k);
      out.push(...this.judge(w, end));
    }
    this.judgedTo = Math.max(this.judgedTo, last);
    for (const f of this.rows.keys()) if (f < end - 3000) this.rows.delete(f);
    return out;
  }

  private judge(w: number, end: number): MaddFound[] {
    const entry = this.ayahs[this.ayah];
    if (!entry) return [];
    const [p, sites] = entry;
    const starts = [0];
    for (let i = 0; i < p.length; i++) if (p[i] === "|") starts.push(i + 1);
    const words = starts.length;
    if (w > words) return [];
    const first = Math.max(1, w - 1), last = Math.min(words, w + 1);
    const from = starts[first - 1], to = last < words ? starts[last] - 1 : p.length;
    const lockAt = this.locks.get(w - 2) ?? this.locks.get(w - 1) ?? this.locks.get(w);
    if (lockAt === undefined) return [];
    const frames: Float64Array[] = [];
    for (let f = Math.max(0, lockAt - BEFORE_FRAMES); f < end; f++) {
      const r = this.rows.get(f);
      if (r) frames.push(r);
    }
    const labels = [...p.slice(from, to)].map(idOf);
    if (frames.length < labels.length || labels.some((x) => x < 1)) return [];
    const sp = spans(frames, labels);
    // This word's short vowels inside it: the reciter's pace.
    const wFrom = starts[w - 1], wTo = w < words ? starts[w] - 1 : p.length;
    for (let i = wFrom; i < wTo; i++)
      if ("aiu".includes(p[i]) && i + 1 < wTo && sp[i - from] > 0) this.shorts.push(sp[i - from]);
    if (this.shorts.length > 400) this.shorts.splice(0, this.shorts.length - 400);
    if (this.shorts.length < this.minShorts) return [];
    const pace = median(this.shorts);
    const out: MaddFound[] = [];
    for (const [i, kind] of sites) {
      if (i < wFrom || i >= wTo || sp[i - from] < 0) continue;
      const ratio = sp[i - from] / pace;
      this.onSite?.(`${this.surah}:${this.ayahNo}:${w}`, kind, ratio);
      if (kind === "l" && ratio < this.leenMin) out.push({ location: { surah: this.surah, ayah: this.ayahNo, word: w }, kind: "leen", ratio });
      if (kind === "m" && w < words) this.munfasil.push(ratio);
    }
    return out;
  }
}
