/**
 * Keeps a take on the reciter's place. Once Tilawa has found where the reciter is, reciting far from there (another
 * page, another surah) is a mistake, not a move: the mushaf stays, the reciter hears a beep and goes back.
 *
 * Going back, near means the opening of an ayah a few ayahs back or anywhere earlier on the same page (repeating: a
 * reciter goes back to an ayah's start, or a few words in the ayah being read). Going forward, near means
 * the next few words only: a lock further ahead (in this ayah, the next one, or later on the page) is a jump, like
 * any other, so the page never shows the reciter a place they haven't reached. Positions are ayah indexes in mushaf
 * order, words are display indexes in their ayah, times are session ms.
 *
 * Look-alikes (mutashabihat: «ولا يحسبن الذين كفروا» and «ولا يحسبن الذين يبخلون», Al Imran 178 and 180): Tilawa
 * follows the shared words in the ayah being read, and relocates at the first word that differs. That word is the
 * other ayah's, in its middle: a slip, not a move (the user's decision, 2026-12-10: the ayah being read comes before
 * the page, the page before the rest of the Quran). So landing in the middle of another ayah on the page is not
 * followed, back or ahead, nor by words going on over there (even from its opening: those are the shared words). Only
 * going back to an ayah's opening (repeating), or ADOPT_AYAHS ayahs, move the place on the page. Ordinary reading stays
 * free: any word of the ayah just before (waqf and ibtida), on through the ayah being repeated, another page (Tilawa
 * finding the reciter again there), and the shared words handed back to the ayah being read (handedBack).
 *
 * Two safety nets keep it from getting in the way:
 * - A lock far away must hold for LEAVE_MS before it counts: Tilawa sometimes locks for a moment on a look-alike ayah
 *   (mutashabihat) elsewhere and comes straight back.
 * - Reciting ADOPT_AYAHS different ayahs, or ADOPT_WORDS words one after another from an ayah's opening (or in the
 *   ayah being read, or the next), over there means the reciter really moved on (or the lock was wrong, or Tilawa lost the place for a few words): the take follows them there. While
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

/** At an ayah's opening (or the word is not known): Tilawa may lock a word late, so the second word counts too. */
const opening = (p: Pos) => p.w <= 1;

/** Whether `to` is a short step forward from `from` (at most AHEAD_WORDS words passed over), or the same word. */
function stepAhead(from: Pos, to: Pos): boolean {
  if (to.i === from.i) return from.w < 0 || to.w < 0 || (to.w >= from.w && to.w - from.w - 1 <= AHEAD_WORDS);
  if (from.w < 0) return to.i > from.i && to.i - from.i <= AHEAD_AYAHS;
  if (to.i !== from.i + 1) return false;
  // Into the next ayah: the words left in this one, and those before `to.w` in the next, were passed over.
  const left = from.n < 0 ? 0 : Math.max(0, from.n - 1 - from.w);
  return left + Math.max(0, to.w) <= AHEAD_WORDS;
}

export class PlaceGuard {
  /** The last ayah followed: where the reciter is. Null until the first lock. */
  anchor: number | null = null;
  /** The place followed, and the furthest reached (going back to repeat leaves it where it was). */
  private at: Pos | null = null;
  private peak: Pos | null = null;
  private away = false;
  /** The earlier ayah being repeated (gone back to at its opening), and how far in: on through it stays near. */
  private repeat: Pos | null = null;
  private far: { since: number; ayahs: Set<number>; run: number; at: Pos; from: Pos } | null = null;

  /** `start`: a resumed session's place, where the take begins anchored. Otherwise the first lock is free. */
  constructor(private readonly pageOf: (index: number) => number, start: number | null = null) {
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
    if (d >= 0) return false;
    // Repeating an earlier ayah: on through it, even past a word Tilawa skipped or a stray lock elsewhere.
    const r = this.repeat;
    if (r && index === r.i && (word < 0 || r.w < 0 || word > r.w)) return true;
    // Any word of the ayah just before (waqf and ibtida); further back, an ayah's opening only (look-alikes, above).
    return (d === -1 || opening(to)) && (d >= -BACK || this.pageOf(index) === this.pageOf(this.peak.i));
  }

  /**
   * Whether a mistake the checker reports at this ayah belongs to the take. Its event can arrive just before the lock
   * that moves the place onto the next page, so the next page counts too. (The checker reports the words a jump
   * passed over itself, before the jump is called.)
   */
  accepts(index: number): boolean {
    if (this.away || this.far?.ayahs.has(index)) return false; // over there for now: maybe a look-alike
    if (this.near(index) || this.anchor === null) return true;
    const d = index - this.anchor;
    return d > 0 && (d <= AHEAD_AYAHS || this.pageOf(index) <= this.pageOf(this.anchor) + 1);
  }

  /** A locked position at this ayah and word (`words`: the ayah's word count), at this time. */
  check(index: number, timeMs: number, word = -1, words = -1): Verdict {
    const to = { i: index, w: word, n: words };
    if (this.near(index, word, words) || this.handedBack(to)) {
      this.follow(to);
      this.far = null;
      if (!this.away) return "follow";
      this.away = false;
      return "back";
    }
    if (!this.far) this.far = { since: timeMs, ayahs: new Set(), run: 0, at: { i: -1, w: -1, n: -1 }, from: to };
    this.far.ayahs.add(index);
    // Words recited one after another over there: each lock a short step on from the one before.
    const prev = this.far.at;
    const onward = word >= 0 && prev.w >= 0 && (prev.i !== index || word > prev.w) && stepAhead(prev, to);
    this.far.run = onward ? this.far.run + 1 : 1;
    if (!onward) this.far.from = to;
    this.far.at = to;
    // Words going on move the place in the ayah being read or the next (Tilawa found the reciter late), or on another
    // page (Tilawa found them again there). Elsewhere on this page they are a look-alike read by mistake, even from
    // its opening (the shared words): only ADOPT_AYAHS ayahs move the place there.
    const from = this.far.from, peak = this.peak!, at = this.at!; // near() is true until the first lock
    const mayMove = [from.i - peak.i, from.i - at.i].some((h) => h === 0 || h === 1)
      || this.pageOf(from.i) !== this.pageOf(peak.i);
    const run = this.far.run >= ADOPT_WORDS && mayMove;
    if (this.far.ayahs.size >= ADOPT_AYAHS || run) {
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
    if (timeMs - this.far.since < LEAVE_MS || (this.far.run > 1 && mayMove)) return "pending";
    this.away = true;
    return "left";
  }

  /**
   * Tilawa followed the shared opening of a look-alike ayah (words from its first one, in order) and now finds the
   * reciter in the ayah being read, or the next, at the word right after them: the shared words were the reciter's own.
   */
  private handedBack(to: Pos): boolean {
    const f = this.far, p = this.peak;
    if (!f || !p || f.from.w !== 0 || f.at.i !== f.from.i || f.at.w + 1 !== to.w) return false;
    return to.i === p.i + 1 || (to.i === p.i && p.w < 0);
  }

  private follow(to: Pos) {
    this.anchor = to.i;
    this.at = to;
    const p = this.peak;
    if (p && to.i < p.i && (opening(to) || this.repeat?.i === to.i)) this.repeat = to;
    else if (!p || to.i > p.i || (to.i === p.i && to.w > p.w)) this.repeat = null; // past the furthest reached
    if (!p || to.i > p.i || (to.i === p.i && (to.w > p.w || p.w < 0))) this.peak = to;
  }

  get isAway(): boolean {
    return this.away;
  }
}
