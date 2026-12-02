/**
 * Diagnostics (a setting, off by default): after each take, a plain-text report of what the model heard, to copy and
 * send by hand. It stays on the device until the reciter copies it. Used to see whether the model hears harakat and
 * madd well enough to warn about them.
 *
 * The heard stream is the model's tokens (tilawa-atomic-v3) with their 40 ms frame: `f:tok`, `^n` when the token
 * lasts n frames (madd, shadda), and for vowels the other vowels the model weighed at that moment, e.g. `{u.12}`.
 * The model's last layer leans on the Quran text it knows and tends to hear the expected vowel; its early layer
 * (`inter1`) hears what was said. So the report also has the early layer's own reading (`earlyLine`).
 */

/** The model inventory: CTC id 1 is "|", id 0 the blank. */
export const TOKENS = "|ءبتثجحخدذرزسشصضطظعغفقكلمنهويںaiuAIU~";
const VOWELS = "aiuAIU";

export interface HeardToken {
  p: string;
  start: number;
  end: number;
  conf: number;
}
export interface Posteriors {
  k: number;
  startFrame: number;
  nFrames: number;
  ids: ArrayLike<number>;
  probs: ArrayLike<number>;
}
export interface EarlyHead {
  startFrame: number;
  nFrames: number;
  vocab: number;
  /** Row-major nFrames x vocab natural-log probabilities. */
  inter1?: ArrayLike<number>;
  /** The 20 ms heads; `gem` is P(geminated) per frame. */
  aux?: { startFrame: number; nFrames: number; gem?: ArrayLike<number> };
}
export interface Evidence {
  frameMs: number;
  phonemes: HeardToken[];
  posteriors?: Posteriors;
  heads?: EarlyHead;
}

export interface TakeLog {
  startedAt: number;
  seconds: number;
  model: string;
  mode: string;
  recited: string[];
  /** "12.3s confirmed wrong_word 2:4:2" */
  checker: string[];
  /** "1.2s 2:1:1": each new locked word. */
  places: string[];
  /** How the microphone's sound came through. */
  mic?: string;
  evidence: Evidence[];
}

const round2 = (x: number) => Math.round(x * 100) / 100;
const short = (x: number) => String(round2(x)).replace(/^0\./, ".");

/** The other vowels the model weighed for a vowel token, at the frame it was surest of it. */
function alternatives(t: HeardToken, post: Posteriors | undefined): string {
  if (!post || !VOWELS.includes(t.p)) return "";
  const id = TOKENS.indexOf(t.p) + 1;
  let best = -1, bestP = -1;
  for (let f = Math.max(t.start, post.startFrame); f <= Math.min(t.end, post.startFrame + post.nFrames - 1); f++) {
    const row = (f - post.startFrame) * post.k;
    for (let j = 0; j < post.k; j++) if (post.ids[row + j] === id && post.probs[row + j] > bestP) { bestP = post.probs[row + j]; best = row; }
  }
  if (best < 0) return "";
  const alts: string[] = [];
  for (let j = 0; j < post.k; j++) {
    const tok = TOKENS[post.ids[best + j] - 1];
    if (tok && tok !== t.p && VOWELS.includes(tok) && post.probs[best + j] >= 0.03) alts.push(`${tok}${short(post.probs[best + j])}`);
  }
  return alts.length ? `{${alts.join(",")}}` : "";
}

/**
 * The early layer's own reading: per frame its likeliest token (repeats merged), `f:tok`, then `^n` when it lasts n
 * frames, `(p)` when it was under .6 sure, for vowels the runner-up vowel when it had .1 or more (`/a.25`), and for
 * consonants the gemination head's top P(shadda) over the run when .2 or more (`~.83`). A silence of 6 frames or more
 * (0.24 s) is written `_n`: an added madd or a held letter shows there.
 */
export function earlyLine(evidence: Evidence[]): string {
  type Run = { f: number; n: number; tok: string; p: number; alt: string; altP: number; gem: number };
  const out: string[] = [];
  let prev = -1;
  let run: Run | null = null;
  let blank = 0;
  const flush = () => {
    if (run) {
      out.push(`${run.f}:${run.tok}${run.n > 1 ? `^${run.n}` : ""}${run.p < 0.6 ? `(${short(run.p)})` : ""}${run.altP >= 0.1 ? `/${run.alt}${short(run.altP)}` : ""}${run.gem >= 0.2 ? `~${short(run.gem)}` : ""}`);
      run = null;
    }
  };
  let next = -1; // the frame the previous rows ended at
  for (const ev of evidence) {
    const h = ev.heads;
    if (!h?.inter1) continue;
    // Rows that don't follow on: what was open ends there, and the silence count starts again.
    if (next >= 0 && h.startFrame !== next) { flush(); if (prev === 0 && blank >= 6) out.push(`_${blank}`); prev = -1; blank = 0; }
    next = h.startFrame + h.nFrames;
    const gem = h.aux?.gem;
    for (let f = 0; f < h.nFrames; f++) {
      const row = f * h.vocab;
      let best = 0, bp = -Infinity;
      for (let c = 0; c < h.vocab; c++) if (h.inter1[row + c] > bp) { bp = h.inter1[row + c]; best = c; }
      if (best !== prev) {
        flush();
        if (prev === 0 && blank >= 6) out.push(`_${blank}`);
        prev = best;
        blank = 0;
        if (best !== 0) run = { f: h.startFrame + f, n: 0, tok: TOKENS[best - 1], p: 0, alt: "", altP: 0, gem: 0 };
      }
      if (best === 0) { blank++; continue; }
      const r = run!;
      r.n++;
      r.p = Math.max(r.p, Math.exp(bp));
      if (VOWELS.includes(r.tok))
        for (const v of VOWELS) {
          if (v === r.tok) continue;
          const q = Math.exp(h.inter1[row + TOKENS.indexOf(v) + 1]);
          if (q > r.altP) { r.altP = q; r.alt = v; }
        }
      else if (gem && h.aux) {
        // The 20 ms heads: aux frames 2F and 2F+1 fall inside 40 ms frame F.
        for (const a of [2 * (h.startFrame + f), 2 * (h.startFrame + f) + 1]) {
          const k = a - h.aux.startFrame;
          if (k >= 0 && k < h.aux.nFrames) r.gem = Math.max(r.gem, gem[k]);
        }
      }
    }
  }
  flush();
  if (prev === 0 && blank >= 6) out.push(`_${blank}`); // a silence at the end (a held last madd)
  return out.join(" ");
}

export function heardLine(evidence: Evidence[]): string {
  const out: string[] = [];
  for (const ev of evidence)
    for (const t of ev.phonemes) {
      const len = t.end - t.start + 1;
      out.push(`${t.start}:${t.p}${len > 1 ? `^${len}` : ""}${t.conf < 0.5 ? "?" : ""}${alternatives(t, ev.posteriors)}`);
    }
  return out.join(" ");
}

export function buildReport(log: TakeLog): string {
  return [
    `## take ${new Date(log.startedAt).toISOString()} · ${Math.round(log.seconds)}s · ${log.model} · ${log.mode}`,
    `recited: ${log.recited.join(" ") || "-"}`,
    `checker: ${log.checker.join(" | ") || "-"}`,
    `places: ${log.places.join(" | ") || "-"}`,
    ...(log.mic ? [`mic: ${log.mic}`] : []),
    `heard (frame=${log.evidence[0]?.frameMs ?? 40}ms): ${heardLine(log.evidence) || "-"}`,
    `early: ${earlyLine(log.evidence) || "-"}`,
  ].join("\n");
}

const KEY = "tilawati-diagnostics";
/** The latest takes only, and never more than this much text. */
const MAX_TAKES = 6;
/** Characters (about twice the bytes): leaves most of Safari's ~5 MB of localStorage to the sessions. */
const MAX_CHARS = 400_000;

export function loadReports(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((r): r is string => typeof r === "string") : [];
  } catch {
    return [];
  }
}

export function saveReport(report: string): void {
  const all = [...loadReports(), report.slice(0, MAX_CHARS)].slice(-MAX_TAKES);
  while (all.length > 1 && all.reduce((n, r) => n + r.length, 0) > MAX_CHARS) all.shift();
  // Storage full: the oldest reports go first, one by one.
  while (all.length) {
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
      return;
    } catch {
      all.shift();
    }
  }
}

export function clearReports(): void {
  try { localStorage.removeItem(KEY); } catch { /* nothing to do */ }
}

/** Everything to paste: a header, then each take. */
export function fullReport(header: string): string {
  return [`# Tilawati diagnostics · ${header}`, `tokens: ${TOKENS}`, ...loadReports()].join("\n\n");
}
