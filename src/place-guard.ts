/**
 * Keeps a take on the reciter's place. Once Tilawa has found where the reciter is, reciting far from there (another
 * page, another surah) is a mistake, not a move: the mushaf stays, the reciter hears a beep and goes back.
 *
 * Going back, near means a few ayahs back or anywhere earlier on the same page (repeating). Going forward, near means
 * the next few words only: a lock further ahead (in this ayah, the next one, or later on the page) is a jump, like
 * any other, so the page never shows the reciter a place they haven't reached. Positions are ayah indexes in mushaf
 * order, words are display indexes in their ayah, times are session ms.
 *
 * Two safety nets keep it from getting in the way:
 * - A lock far away must hold for LEAVE_MS before it counts: Tilawa sometimes locks for a moment on a look-alike ayah
 *   (mutashabihat) elsewhere and comes straight back.
 * - Reciting ADOPT_AYAHS different ayahs, or ADOPT_WORDS words one after another, over there means the reciter really
 *   moved on (or the lock was wrong): the take follows them there. A jump already called stays recorded as a mistake.
 */

/** How many ayahs back (repeating) still count as near. */
export const BACK = 3;
/** How many words a step forward may pass over (Tilawa can lock a word or two late, or skip a short one). */
export const AHEAD_WORDS = 3;
/** For a checker's mistake: how many ayahs ahead it may be (it reports skipped words as it goes). */
const AHEAD_AYAHS = 2;
export const LEAVE_MS = 1500;
export const ADOPT_AYAHS = 3;
/** Or this many words one after another over there (a wrong lock on a look-alike phrase, corrected further on). */
export const ADOPT_WORDS = 3;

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

export class PlaceGuard {
  /** The last ayah followed: where the reciter is. Null until the first lock. */
  anchor: number | null = null;
  /** The word followed in the anchor ayah, and that ayah's word count (-1: not known). */
  private anchorWord = -1;
  private anchorWords = -1;
  private away = false;
  private far: { since: number; ayahs: Set<number>; run: number; at: [number, number, number] } | null = null;

  /** `start`: a resumed session's place, where the take begins anchored. Otherwise the first lock is free. */
  constructor(private readonly pageOf: (index: number) => number, start: number | null = null, startWord = -1) {
    this.anchor = start;
    if (start !== null) this.anchorWord = startWord;
  }

  /** Whether a lock at this ayah and word (-1: not known, so any word of the ayah) is near the place. */
  near(index: number, word = -1): boolean {
    if (this.anchor === null) return true;
    const d = index - this.anchor;
    if (d < 0) return d >= -BACK || this.pageOf(index) === this.pageOf(this.anchor);
    if (d === 0) return this.anchorWord < 0 || word - this.anchorWord - 1 <= AHEAD_WORDS;
    if (d > 1) return false;
    // Into the next ayah: the words left in this one, and those before `word` in the next, were passed over.
    const left = this.anchorWord < 0 || this.anchorWords < 0 ? 0 : Math.max(0, this.anchorWords - 1 - this.anchorWord);
    return left + Math.max(0, word) <= AHEAD_WORDS;
  }

  /**
   * Whether a mistake the checker reports at this ayah belongs to the take. Its event can arrive just before the lock
   * that moves the place onto the next page, so the next page counts too.
   */
  accepts(index: number): boolean {
    if (this.away) return false;
    if (this.near(index) || this.anchor === null) return true;
    const d = index - this.anchor;
    return d > 0 && (d <= AHEAD_AYAHS || this.pageOf(index) <= this.pageOf(this.anchor) + 1);
  }

  /** A locked position at this ayah and word (`words`: the ayah's word count), at this time. */
  check(index: number, timeMs: number, word = -1, words = -1): Verdict {
    if (this.near(index, word)) {
      this.follow(index, word, words);
      this.far = null;
      if (!this.away) return "follow";
      this.away = false;
      return "back";
    }
    if (!this.far) this.far = { since: timeMs, ayahs: new Set(), run: 0, at: [-1, -1, -1] };
    this.far.ayahs.add(index);
    // Words recited one after another over there: each lock a short step on from the one before.
    const [ai, aw, an] = this.far.at;
    const next = word >= 0 && aw >= 0 && ((index === ai && word > aw && word - aw - 1 <= AHEAD_WORDS) || (index === ai + 1 && an >= 0 && an - 1 - aw + word <= AHEAD_WORDS));
    this.far.run = next ? this.far.run + 1 : 1;
    this.far.at = [index, word, words];
    if (this.far.ayahs.size >= ADOPT_AYAHS || this.far.run >= ADOPT_WORDS) {
      const wasAway = this.away;
      this.follow(index, word, words);
      this.away = false;
      this.far = null;
      // A wrong first lock is fixed without a fuss: only a real departure was a mistake.
      return wasAway ? "moved" : "follow";
    }
    if (this.away) return "away";
    if (timeMs - this.far.since < LEAVE_MS) return "pending";
    this.away = true;
    return "left";
  }

  private follow(index: number, word: number, words: number) {
    // Going back within the ayah (repeating) moves the place back too.
    this.anchor = index;
    this.anchorWord = word;
    this.anchorWords = words;
  }

  get isAway(): boolean {
    return this.away;
  }
}
