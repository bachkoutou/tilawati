/**
 * Keeps a take on the reciter's place. Once Tilawa has found where the reciter is, a lock far from there (another
 * page, another surah) is a mistake, not a move: the mushaf stays, the reciter hears a beep and goes back.
 *
 * Near means the same mushaf page, or a few ayahs either side (repeating the last ayahs, or crossing onto the next
 * page). Positions are ayah indexes in mushaf order.
 */

/** How many ayahs back (repeating) and ahead (a short skip, which the checker reports itself) still count as near. */
export const BACK = 3;
export const AHEAD = 2;

export type Verdict =
  /** On the place, or the first lock of the take: follow it. */
  | "follow"
  /** Just went somewhere else: a mistake, said once. */
  | "left"
  /** Still somewhere else. */
  | "away"
  /** Came back after being away: follow it again. */
  | "back";

export class PlaceGuard {
  /** The last ayah followed: where the reciter is. Null until the first lock. */
  anchor: number | null = null;
  private away = false;

  /** The first lock of a take is free, so it can be anywhere. */
  constructor(private readonly pageOf: (index: number) => number) {}

  near(index: number): boolean {
    if (this.anchor === null) return true;
    const d = index - this.anchor;
    return (d >= -BACK && d <= AHEAD) || this.pageOf(index) === this.pageOf(this.anchor);
  }

  /** A locked position at this ayah. */
  check(index: number): Verdict {
    if (this.near(index)) {
      this.anchor = index;
      const was = this.away;
      this.away = false;
      return was ? "back" : "follow";
    }
    if (this.away) return "away";
    this.away = true;
    return "left";
  }

  get isAway(): boolean {
    return this.away;
  }
}
