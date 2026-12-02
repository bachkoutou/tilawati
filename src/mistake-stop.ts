/**
 * "Stop at a mistake" (a setting): after a mistake the take holds on its word. Reciting on is not followed, the page
 * doesn't turn, and nothing recited past it is kept, until the reciter goes back to the word (or before it). A new
 * slip on the way through again is a new mistake, and holds again.
 *
 * Places are [ayah index in mushaf order, word]; the word is Tilawa's reference word.
 */

export type Place = readonly [number, number];
export type Step = "follow" | "held" | "released";

const cmp = (a: Place, b: Place) => a[0] - b[0] || a[1] - b[1];

export class MistakeStop {
  /** Open mistakes by id: the take holds on the earliest. */
  private readonly open = new Map<string, Place>();
  /** Mistakes the reciter already went back over: never held on again, however the checker reports them later. */
  private readonly done = new Set<string>();
  /** The reciter went past the held word. */
  private past = false;

  /** The word the take holds on, or null. */
  get at(): Place | null {
    let first: Place | null = null;
    for (const p of this.open.values()) if (!first || cmp(p, first) < 0) first = p;
    return first;
  }

  /** A mistake was reported (suspected or confirmed), or moved to another word. */
  mistake(id: string, at: Place): void {
    if (this.done.has(id)) return;
    const before = this.at;
    this.open.set(id, at);
    const now = this.at!;
    if (!before || cmp(now, before) !== 0) this.past = false;
  }

  /** The checker took a mistake back: the take holds on the next open one, if any. */
  takenBack(id: string): void {
    this.open.delete(id);
    if (!this.open.size) this.past = false;
  }

  /** The take moved to another place: everything it held on is gone. */
  clear(): void {
    for (const id of this.open.keys()) this.done.add(id);
    this.open.clear();
    this.past = false;
  }

  /** Whether a place lies past the held word (what is recited there isn't kept). */
  beyond(at: Place): boolean {
    const h = this.at;
    return !!h && cmp(at, h) > 0;
  }

  /** The reciter is at this place. */
  position(at: Place): Step {
    const h = this.at;
    if (!h) return "follow";
    if (cmp(at, h) > 0) {
      this.past = true;
      return "held";
    }
    if (!this.past) return "follow";
    // Back at the word, or before it, after going past: they're going through it again.
    this.clear();
    return "released";
  }
}
