/**
 * "Stop at a mistake" (a setting): after a mistake the take holds on its word. Reciting on is not followed, the page
 * doesn't turn, and nothing recited past it is kept, until the reciter goes back to the word and recites it again.
 *
 * Places are [ayah index in mushaf order, word]; the word is Tilawa's reference word.
 */

export type Place = readonly [number, number];
export type Step = "follow" | "held" | "released";

const cmp = (a: Place, b: Place) => a[0] - b[0] || a[1] - b[1];

export class MistakeStop {
  private hold: { id: string; at: Place; past: boolean } | null = null;

  /** The word the take holds on, or null. */
  get at(): Place | null {
    return this.hold?.at ?? null;
  }

  /** A mistake was reported (suspected or confirmed): hold on it, unless the take already holds on an earlier word. */
  mistake(id: string, at: Place): void {
    if (this.hold && cmp(at, this.hold.at) >= 0) return;
    this.hold = { id, at, past: false };
  }

  /** The take moved to another place: whatever it held on is gone. */
  clear(): void {
    this.hold = null;
  }

  /** The checker took a mistake back: if it is the one held on, let go. */
  takenBack(id: string): void {
    if (this.hold?.id === id) this.hold = null;
  }

  /** Whether a place lies past the held word (what is recited there isn't kept). */
  beyond(at: Place): boolean {
    return !!this.hold && cmp(at, this.hold.at) > 0;
  }

  /** The reciter is at this place. */
  position(at: Place): Step {
    const h = this.hold;
    if (!h) return "follow";
    if (cmp(at, h.at) > 0) {
      h.past = true;
      return "held";
    }
    if (!h.past) return "follow";
    this.hold = null;
    return "released";
  }
}
