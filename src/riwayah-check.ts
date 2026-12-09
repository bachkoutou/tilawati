/**
 * The Hafs reading of a Warsh word (the test bench, Warsh). Tilawa's checker forgives a word with one letter or one
 * madd changed (it was made for slips of memory), and those are just the words where Warsh and Hafs differ: فَلَا يَخَافُ
 * read وَلَا, مَلِكِ read مَالِكِ, يُومِنُونَ read يُؤْمِنُونَ. Riwayat's hafs-forms.json lists each such word with the
 * stretch around it (the word before, the word, the word after) read both ways: the Warsh way, and with only that word's
 * change undone (the Hafs way), and a naql joining a neighbour to it (the vowel off the word before, the hamza back on
 * the word after); a neighbour's own changes stay Warsh's, judged on their own words (hafs-forms-v2). Once the reciter is past the word, the model's reading of that stretch of audio is scored both ways; when the Hafs way wins by MARGIN nats, the word is
 * a mistake.
 *
 * The score: the best path of the sounds through the stretch (CTC, `|` heard as a pause), with a filler that takes any
 * frame before and after them at that frame's own best (so the stretch can be a little wider than the words).
 */
import { tuned } from "./tune";
import { TOKENS } from "./harakat";

export interface WordAt {
  surah: number;
  ayah: number;
  word: number;
}
export interface Found {
  location: WordAt;
  /** Nats by which the Hafs way won. */
  margin: number;
  /** The word's own sounds, the Warsh way and the Hafs way (when the list has them). */
  expected?: string;
  heard?: string;
  /** The rule that makes the difference (hafs-forms.json's RULES: naql, ibdal, farsh…). */
  rule?: string;
}
/** The evidence's top-k posteriors (see @tilawa/core's TopKPosteriors). */
export interface TopK {
  k: number;
  startFrame: number;
  nFrames: number;
  ids: ArrayLike<number>;
  probs: ArrayLike<number>;
}

/** By how much the Hafs way must win (nats). */
export const MARGIN = tuned("riwayah.MARGIN");
/**
 * A hamza difference is a short stretch of sound, so its margins are smaller: on unheard voices (early layer) 2.5 nats
 * catches ~95% of Hafs hamzas with 1 false red in 227 correct Warsh words, as 4 does (86%).
 */
export const MARGIN_HAMZA = tuned("riwayah.MARGIN_HAMZA");
/**
 * Which of the model's layers is listened to. The last one, fine-tuned on Warsh, has learnt the Warsh words so well
 * that it hears them where they weren't said (يُؤْمِنُونَ heard «يُومِنُونَ»); its early layer (inter1) hears what was
 * said: on unheard voices, a Hafs hamza caught 86% of the time against 63%, with fewer false reds.
 */
export type Layer = "early" | "final" | "auto";
/** "auto": the early layer for a hamza difference (measured), the last one for the others (until they are measured). */
export const LAYER: Layer = (["auto", "early", "final"] as const)[tuned("riwayah.layer")] ?? "auto";

/** Whether a word's two readings differ only by a hamza (يُومِنُونَ / يُؤْمِنُونَ): letters alike but for ء. */
export function hamzaOnly(warsh: string, hafs: string): boolean {
  const skeleton = (x: string) => x.replace(/[aiuAIUء]/g, "");
  return warsh !== hafs && skeleton(warsh) === skeleton(hafs) && /ء/.test(warsh + hafs);
}
/** A sound outside the model's top k for the frame: this likely. */
const FLOOR = Math.log(1e-4);
/** The stretch starts this long before the first lock on its words (40 ms frames, 2 s): a lock comes well into a word, and the word before may not have been locked at all. */
const BEFORE = 50;
/** How long a pause on a word before it is judged (ms). */
const PAUSE_MS = 1200;
const VOCAB = TOKENS.length + 1;
const BOUNDARY = 1;

/** The ids of a stretch's sounds (no `|`). */
export function ids(sounds: string): number[] {
  return [...sounds].map((c) => TOKENS.indexOf(c) + 1).filter((i) => i > 0);
}

/** The best path of `labels` through the frames (rows of log-probabilities by id), with a filler around it. */
export function windowScore(frames: ArrayLike<number>[], labels: number[]): number {
  const ext = [0];
  for (const l of labels) ext.push(l, 0);
  const n = ext.length;
  const NEG = -1e9;
  let a = new Float64Array(n).fill(NEG);
  let pre = 0, best = NEG;
  for (const row of frames) {
    let filler = -Infinity;
    for (let c = 0; c < VOCAB; c++) if (row[c] > filler) filler = row[c];
    const next = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = a[i];
      if (i >= 1 && a[i - 1] > s) s = a[i - 1];
      if (i >= 2 && ext[i] !== 0 && ext[i] !== ext[i - 2] && a[i - 2] > s) s = a[i - 2];
      if (i <= 1 && pre > s) s = pre;
      next[i] = s + row[ext[i]];
    }
    a = next;
    pre += filler;
    best = Math.max(best + filler, a[n - 1], a[n - 2]);
  }
  return best;
}

/** A listed word: the stretch the Warsh way, with the word's change undone (the Hafs way), then the word itself both ways
 * (hafs-forms.json). */
export type Form = [string, string, string?, string?, string?];

/** The rules whose difference is a hamza (said, dropped, or moved): judged as a hamza (early layer, its margin). */
export const HAMZA_RULES = new Set(["naql", "ibdal", "hamza"]);
/**
 * Rules left unjudged. The ya of possession (فَطَرَنِيَ أَفَلَا, عِندِيَ أَوَلَمْ, مَعِي): Al-Jazaery, a careful Warsh
 * reciter, reads many of them otherwise than our draft rule; until the reciters confirm it, it would only make red.
 */
export const SKIP_RULES: Set<string> = new Set(tuned("riwayah.ya") ? [] : ["ya-idafa"]);
/**
 * Where the check runs: on Warsh, a Warsh word read the Hafs way (setting riwayah.on); on Hafs, the mirror, a Hafs word
 * read the Warsh way (riwayah.warsh, public: off the bench `tuned` gives the defaults; measured on al-Jazaery's Warsh,
 * 71% flagged, and al-Minshawy's Hafs, 0.1% falsely; the user's yes, 2026-12-08). Not on Qalun yet.
 */
export function riwayahCheckWanted(riwayah: "hafs" | "warsh" | "qalun", value: (key: string) => number = tuned): boolean {
  if (riwayah === "warsh") return value("riwayah.on") === 1;
  return riwayah === "hafs" && value("riwayah.warsh") === 1;
}
export const isHamzaRule = (rule: string | undefined): boolean => !!rule && HAMZA_RULES.has(rule);

type Pending = { at: WordAt; start: number };
const keyOf = (w: WordAt) => `${w.surah}:${w.ayah}:${w.word}`;

/**
 * Follows a take: the model's top-k rows as they come and each word Tilawa locks on. A listed word is judged once the
 * reciter is two words on, on another ayah, after a pause, or at the end of the take; once per take.
 */
export class RiwayahWatch {
  /** Log-probability rows by absolute frame (`|` merged into the blank, as the engine reads it), of each layer. */
  private readonly rows = { early: new Map<number, Float64Array>(), final: new Map<number, Float64Array>() };
  private readonly pending = new Map<string, Pending>();
  private readonly judged = new Set<string>();
  /** The first lock on each word of the current ayah (frame). */
  private readonly locks = new Map<number, number>();
  private ayah = "";
  private lastMs = 0;
  /** For the bench's diagnostic report: every listed word judged, its margin (null: no audio for it) and layer. */
  onJudge?: (key: string, margin: number | null, layer: string) => void;
  /** The furthest word locked in the current ayah: a pause judges up to it, not the word after (not said yet). */
  private lastWord = 0;
  /** The frame of the last lock: a word skipped next is heard after it. */
  private lastFrame = 0;
  private heardTo = 0;

  constructor(private readonly forms: Record<string, Form>, private readonly margin = MARGIN, private readonly frameMs = 40, readonly layer: Layer = LAYER, private readonly hamzaMargin = MARGIN_HAMZA, private readonly skip: Set<string> = SKIP_RULES) {}

  /** The early layer's rows (every sound's log-probability), when that is the layer listened to. */
  addEarly(h: { startFrame: number; nFrames: number; vocab: number; inter1?: ArrayLike<number> }): void {
    // The last layer is kept too in "auto": a model with no early layer falls back to it.
    if (this.layer === "final" || !h.inter1) return;
    for (let f = 0; f < h.nFrames; f++) {
      const row = new Float64Array(VOCAB).fill(FLOOR);
      for (let c = 0; c < Math.min(VOCAB, h.vocab); c++) row[c] = h.inter1[f * h.vocab + c];
      // The word boundary is heard as a pause, as the blank (log of the sum of both).
      const a = row[0], b = row[BOUNDARY], m = Math.max(a, b);
      row[0] = m + Math.log(Math.exp(a - m) + Math.exp(b - m));
      row[BOUNDARY] = FLOOR;
      this.rows.early.set(h.startFrame + f, row);
    }
    this.heardTo = Math.max(this.heardTo, h.startFrame + h.nFrames);
  }

  /** The last layer's top-k rows, when that is the layer listened to. */
  add(p: TopK): void {
    if (this.layer === "early") return;
    for (let f = 0; f < p.nFrames; f++) {
      const row = new Float64Array(VOCAB).fill(FLOOR);
      let blank = 0;
      for (let j = 0; j < p.k; j++) {
        const id = p.ids[f * p.k + j], q = p.probs[f * p.k + j];
        if (id === 0 || id === BOUNDARY) blank += q;
        else if (id < VOCAB) row[id] = Math.log(Math.max(q, 1e-4));
      }
      if (blank > 0) row[0] = Math.log(Math.max(blank, 1e-4));
      this.rows.final.set(p.startFrame + f, row);
    }
    this.heardTo = Math.max(this.heardTo, p.startFrame + p.nFrames);
  }

  /** A lock on a word at this time. Returns the listed words now behind the reciter that were read the Hafs way. */
  lock(at: WordAt, timeMs: number): Found[] {
    const frame = Math.floor(timeMs / this.frameMs);
    this.lastMs = timeMs;
    const ayah = `${at.surah}:${at.ayah}`;
    const out: Found[] = [];
    if (ayah !== this.ayah) {
      // Another ayah: what is left of the last one is behind the reciter.
      out.push(...this.judge(() => true, frame));
      this.ayah = ayah;
      this.locks.clear();
      this.lastWord = 0;
    }
    // The words since the last lock too: the engine often locks first a few words into an ayah (107:1 أَرَٰٓيْتَ went
    // unjudged, the user's take, 2026-12-08). Their audio comes after the reciter's last place.
    const from = Math.min(at.word - 1, this.lastWord + 1);
    this.lastWord = Math.max(this.lastWord, at.word);
    if (!this.locks.has(at.word)) this.locks.set(at.word, frame);
    const prevFrame = this.lastFrame; // the reciter's last place, in this ayah or the one before
    this.lastFrame = frame;
    for (let w = from; w <= at.word + 1; w++) {
      const word = { surah: at.surah, ayah: at.ayah, word: w };
      const k = keyOf(word);
      if (w < 1 || !this.forms[k] || this.judged.has(k) || this.pending.has(k)) continue;
      const rule = this.forms[k][4];
      if (rule && this.skip.has(rule)) continue;
      const first = Math.min(this.locks.get(w - 1) ?? Infinity, this.locks.get(w) ?? Infinity, frame);
      const skipped = w < at.word - 1 && !this.locks.has(w);
      this.pending.set(k, { at: word, start: skipped ? prevFrame : Math.max(0, first - BEFORE) });
    }
    out.push(...this.judge((p) => p.at.word <= at.word - 2, frame));
    return out;
  }

  /** Time going by with no new word: after a pause, the words in play are judged. */
  settle(timeMs: number): Found[] {
    if (!this.pending.size || timeMs - this.lastMs < PAUSE_MS) return [];
    return this.judge((p) => p.at.word <= this.lastWord, Math.floor(timeMs / this.frameMs));
  }

  /** The take is over. */
  finish(timeMs = Infinity): Found[] {
    const out = this.judge((p) => p.at.word <= this.lastWord, Math.min(this.heardTo, Math.floor(timeMs / this.frameMs)));
    this.pending.clear();
    this.ayah = "";
    this.lastWord = 0;
    this.locks.clear();
    return out;
  }

  private judge(due: (p: Pending) => boolean, end: number): Found[] {
    const out: Found[] = [];
    for (const [k, p] of this.pending) {
      if (!due(p)) continue;
      this.pending.delete(k);
      this.judged.add(k);
      const [warsh, hafs, expected, heard, rule] = this.forms[k];
      const hamza = rule ? isHamzaRule(rule) : hamzaOnly(expected ?? warsh, heard ?? hafs);
      let layer: "early" | "final" = this.layer !== "auto" ? this.layer : hamza ? "early" : "final";
      // No early layer (the light model has none): the last one, rather than nothing.
      if (layer === "early" && !this.rows.early.size) layer = "final";
      const rows = this.rows[layer];
      const frames: Float64Array[] = [];
      for (let f = p.start; f < end; f++) {
        const r = rows.get(f);
        if (r) frames.push(r);
      }
      if (!frames.length) {
        this.onJudge?.(k, null, layer);
        continue;
      }
      const margin = windowScore(frames, ids(hafs)) - windowScore(frames, ids(warsh));
      this.onJudge?.(k, margin, layer);
      if (margin >= (hamza ? this.hamzaMargin : this.margin)) out.push({ location: p.at, margin, ...(expected ? { expected } : {}), ...(heard ? { heard } : {}), ...(rule ? { rule } : {}) });
    }
    this.trim(end);
    return out;
  }

  /** Forgets the frames no word in play needs. */
  private trim(now: number) {
    let keep = Math.min(now - 100, this.lastFrame); // a word skipped next is heard from the last lock on
    for (const p of this.pending.values()) keep = Math.min(keep, p.start);
    for (const rows of [this.rows.early, this.rows.final]) for (const f of rows.keys()) if (f < keep) rows.delete(f);
  }
}
