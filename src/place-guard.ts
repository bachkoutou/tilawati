/**
 * Keeps a take on the reciter's place. Once Tilawa has found where the reciter is, reciting far from there (another
 * page, another surah) is a mistake, not a move: the mushaf stays, the reciter hears a beep and goes back.
 *
 * Near means the same mushaf page, or a few ayahs either side (repeating the last ayahs, or crossing onto the next
 * page). Positions are ayah indexes in mushaf order, times are session ms.
 *
 * Two safety nets keep it from getting in the way:
 * - A lock far away must hold for LEAVE_MS before it counts: Tilawa sometimes locks for a moment on a look-alike ayah
 *   (mutashabihat) elsewhere and comes straight back.
 * - Reciting ADOPT_AYAHS different ayahs over there means the reciter really moved on (or the first lock was wrong):
 *   the take follows them there. The jump stays recorded as a mistake.
 */

/** How many ayahs back (repeating) and ahead (a short skip, which the checker reports itself) still count as near. */
export const BACK = 3;
export const AHEAD = 2;
export const LEAVE_MS = 1500;
export const ADOPT_AYAHS = 3;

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
  private away = false;
  private far: { since: number; ayahs: Set<number> } | null = null;

  /** `start`: a resumed session's place, where the take begins anchored. Otherwise the first lock is free. */
  constructor(private readonly pageOf: (index: number) => number, start: number | null = null) {
    this.anchor = start;
  }

  near(index: number): boolean {
    if (this.anchor === null) return true;
    const d = index - this.anchor;
    return (d >= -BACK && d <= AHEAD) || this.pageOf(index) === this.pageOf(this.anchor);
  }

  /**
   * Whether a mistake the checker reports at this ayah belongs to the take. Its event can arrive just before the lock
   * that moves the place onto the next page, so the next page counts too.
   */
  accepts(index: number): boolean {
    if (this.away) return false;
    return this.near(index) || (this.anchor !== null && this.pageOf(index) === this.pageOf(this.anchor) + 1);
  }

  /** A locked position at this ayah, at this time. */
  check(index: number, timeMs: number): Verdict {
    if (this.near(index)) {
      this.anchor = index;
      this.far = null;
      if (!this.away) return "follow";
      this.away = false;
      return "back";
    }
    if (!this.far) this.far = { since: timeMs, ayahs: new Set() };
    this.far.ayahs.add(index);
    if (this.far.ayahs.size >= ADOPT_AYAHS) {
      const wasAway = this.away;
      this.anchor = index;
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

  get isAway(): boolean {
    return this.away;
  }
}
