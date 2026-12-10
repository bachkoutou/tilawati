/**
 * Keeps a take on the reciter's place. Once Tilawa has found where the reciter is, reciting far from there (another
 * page, another surah) is a mistake, not a move: the mushaf stays, the reciter hears a beep and goes back.
 *
 * Going back, near means a few ayahs back or anywhere earlier on the same page (repeating). Going forward, near means
 * the next few words only: a lock further ahead (in this ayah, the next one, or later on the page) is a jump, like
 * any other, so the page never shows the reciter a place they haven't reached. Positions are ayah indexes in mushaf
 * order, words are display indexes in their ayah, times are session ms.
 *
 * Look-alikes (mutashabihat; the user's decision, 2026-12-10: the ayah being read comes before the page, the page
 * before the rest of the Quran). Al Imran 178 and 180 both open «ولا يحسبن الذين»: Tilawa follows the shared words in
 * the ayah being read, and relocates at the first word that differs, into the other one. A lock in an ayah that opens
 * like the ayah being read (or the next), or that follows an ayah ending like it (once its end is reached), is a slip: never followed, whatever
 * the page or the words going on over there, and the checker's mistakes there don't count. The shared words Tilawa
 * followed over there are handed back to the ayah being read. Only ADOPT_AYAHS ayahs move the place.
 *
 * Two safety nets keep it from getting in the way:
 * - A lock far away must hold for LEAVE_MS before it counts: Tilawa sometimes locks for a moment on a look-alike ayah
 *   (mutashabihat) elsewhere and comes straight back.
 * - Reciting ADOPT_AYAHS different ayahs, or ADOPT_WORDS words one after another, over there means the reciter really
 *   moved on (or the lock was wrong, or Tilawa lost the place for a few words): the take follows them there. While
 *   the locks go on word after word, the jump isn't called yet; one already called stays recorded as a mistake.
 * - Forward is measured from the furthest place reached, so a stray lock back for a moment doesn't make the
 *   reciter's next word a jump. Without a word to measure from (a resumed take before its first lock), a couple of
 *   ayahs ahead are still near: Tilawa needs a few words to find the place.
 */
import { tuned } from "./tune";

/** How many ayahs back (repeating) still count as near. */
export const BACK = tuned("guard.BACK"); // 3 (test bench: src/tune.ts)
/** How many words a step forward may pass over (Tilawa can lock a word or two late, or skip a short one). */
export const AHEAD_WORDS = tuned("guard.AHEAD_WORDS"); // 0 (the user's choice, 2026-12-05; was 3) (test bench: src/tune.ts)
/** For a checker's mistake: how many ayahs ahead it may be (it reports skipped words as it goes). */
const AHEAD_AYAHS = 2;
export const LEAVE_MS = tuned("guard.LEAVE_MS"); // 1500 (test bench: src/tune.ts)
export const ADOPT_AYAHS = tuned("guard.ADOPT_AYAHS"); // 3 (test bench: src/tune.ts)
/** Or this many words one after another over there (a wrong lock on a look-alike phrase, corrected further on). */
export const ADOPT_WORDS = tuned("guard.ADOPT_WORDS"); // 3 (test bench: src/tune.ts)

export type Verdict =
  /** On the place, or the first lock of the take: follow it. */
  | "follow"
  /** Far, but not long enough to count yet: stay put, say nothing. */
  | "pending"
  /** Just left the place: a mistake, said once. */
  | "left"
  /** Still somewhere else. */
  | "away"
  /** Came back after being away: follow it again. */
  | "back"
  /** Stayed over there for a while: that is the place now. */
  | "moved";

/** A place: ayah index, display word (-1: not known), the ayah's word count (-1: not known). */
type Pos = { i: number; w: number; n: number };

/** Whether `to` is a short step forward from `from` (at most AHEAD_WORDS words passed over), or the same word. */
function stepAhead(from: Pos, to: Pos): boolean {
  if (to.i === from.i) return from.w < 0 || to.w < 0 || (to.w >= from.w && to.w - from.w - 1 <= AHEAD_WORDS);
  if (from.w < 0) return to.i > from.i && to.i - from.i <= AHEAD_AYAHS;
  if (to.i !== from.i + 1) return false;
  // Into the next ayah: the words left in this one, and those before `to.w` in the next, were passed over.
  const left = from.n < 0 ? 0 : Math.max(0, from.n - 1 - from.w);
  return left + Math.max(0, to.w) <= AHEAD_WORDS;
}

/** Arabic letters only: no harakat, no Quranic marks, no tatweel; alif forms as one. */
const bare = (w: string) => w.normalize("NFC").replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
  .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627");
/** How many words make a look-alike opening or ending. */
const ALIKE_WORDS = 2;

/** Whether two ayahs open alike (their first ALIKE_WORDS words), or end alike (their last). */
export function lookAlike(a: string[], b: string[]): { opening: boolean; ending: boolean } {
  const same = (x: string[], y: string[]) => x.length === ALIKE_WORDS && y.length === ALIKE_WORDS && x.every((w, k) => bare(w) === bare(y[k]));
  return { opening: same(a.slice(0, ALIKE_WORDS), b.slice(0, ALIKE_WORDS)), ending: same(a.slice(-ALIKE_WORDS), b.slice(-ALIKE_WORDS)) };
}

export class PlaceGuard {
  /** The last ayah followed: where the reciter is. Null until the first lock. */
  anchor: number | null = null;
  /** The place followed, and the furthest reached (going back to repeat leaves it where it was). */
  private at: Pos | null = null;
  private peak: Pos | null = null;
  private away = false;
  private far: { since: number; ayahs: Set<number>; run: number; at: Pos; slips: boolean } | null = null;

  /** `start`: a resumed session's place, where the take begins anchored. Otherwise the first lock is free. */
  /** `words`: an ayah's words by its index (null: not known), for the look-alikes; without it, none are found. */
  constructor(private readonly pageOf: (index: number) => number, start: number | null = null,
    private readonly words: (index: number) => string[] | null = () => null) {
    if (start !== null) this.follow({ i: start, w: -1, n: -1 });
  }

  /** Whether a lock at this ayah and word (-1: not known, so any word of the ayah) is near the place. */
  near(index: number, word = -1, words = -1): boolean {
    if (!this.at || !this.peak) return true;
    const to = { i: index, w: word, n: words };
    if (stepAhead(this.at, to) || stepAhead(this.peak, to)) return true;
    // Back, to repeat: up to the furthest place reached, a few ayahs back, or anywhere earlier on the page.
    const d = index - this.peak.i;
    if (d === 0) return word < 0 || this.peak.w < 0 || word <= this.peak.w;
    return d < 0 && (d >= -BACK || this.pageOf(index) === this.pageOf(this.peak.i));
  }

  /**
   * Whether a mistake the checker reports at this ayah belongs to the take. Its event can arrive just before the lock
   * that moves the place onto the next page, so the next page counts too. (The checker reports the words a jump
   * passed over itself, before the jump is called.)
   */
  accepts(index: number): boolean {
    if (this.away || this.slip(index)) return false;
    if (this.near(index) || this.anchor === null) return true;
    const d = index - this.anchor;
    return d > 0 && (d <= AHEAD_AYAHS || this.pageOf(index) <= this.pageOf(this.anchor) + 1);
  }

  /** A locked position at this ayah and word (`words`: the ayah's word count), at this time. */
  check(index: number, timeMs: number, word = -1, words = -1): Verdict {
    const to = { i: index, w: word, n: words };
    const slip = this.slip(index);
    if (!slip && (this.near(index, word, words) || this.handedBack(to))) {
      this.follow(to);
      this.far = null;
      if (!this.away) return "follow";
      this.away = false;
      return "back";
    }
    if (!this.far) this.far = { since: timeMs, ayahs: new Set(), run: 0, at: { i: -1, w: -1, n: -1 }, slips: true };
    this.far.slips &&= slip;
    this.far.ayahs.add(index);
    // Words recited one after another over there: each lock a short step on from the one before.
    const prev = this.far.at;
    const onward = word >= 0 && prev.w >= 0 && (prev.i !== index || word > prev.w) && stepAhead(prev, to);
    this.far.run = onward ? this.far.run + 1 : 1;
    this.far.at = to;
    if (this.far.ayahs.size >= ADOPT_AYAHS || (this.far.run >= ADOPT_WORDS && !slip)) {
      const wasAway = this.away;
      this.peak = null; // the place starts over there
      this.follow(to);
      this.away = false;
      this.far = null;
      // A wrong lock is fixed without a fuss: only a real departure was a mistake.
      return wasAway ? "moved" : "follow";
    }
    if (this.away) return "away";
    // Going on word after word over there: wait and see if it holds (Tilawa found the reciter again).
    if (timeMs - this.far.since < LEAVE_MS || (this.far.run > 1 && !slip)) return "pending";
    this.away = true;
    return "left";
  }

  /**
   * Whether this ayah is a look-alike of the place: it opens like the ayah being read or the next one, or it follows
   * an ayah that ends like the ayah being read. The ayah being read and the next are never one.
   */
  private slip(index: number): boolean {
    const p = this.peak;
    if (!p || index === p.i || index === p.i + 1) return false;
    const here = this.words(p.i), next = this.words(p.i + 1), there = this.words(index), before = this.words(index - 1);
    if (!there || !here) return false;
    return lookAlike(there, here).opening || (!!next && lookAlike(there, next).opening)
      // Only once the reciter has reached the end of their ayah (endings like «غفور رحيم» are everywhere).
      || (!!before && index - 1 !== p.i && p.n > 0 && p.w >= p.n - 1 && lookAlike(before, here).ending);
  }

  /**
   * Tilawa followed the shared words in a look-alike only (each lock over there a slip, word after word from its
   * first) and now finds the reciter in the ayah being read or the next, right after them: those words were theirs.
   */
  private handedBack(to: Pos): boolean {
    const f = this.far, p = this.peak;
    if (!f || !f.slips || !p || f.at.w < 0 || to.w !== f.at.w + 1) return false;
    return to.i === p.i + 1 || to.i === p.i;
  }

  private follow(to: Pos) {
    this.anchor = to.i;
    this.at = to;
    const p = this.peak;
    if (!p || to.i > p.i || (to.i === p.i && (to.w > p.w || p.w < 0))) this.peak = to;
  }

  get isAway(): boolean {
    return this.away;
  }
}
