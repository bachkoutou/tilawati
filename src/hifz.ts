/**
 * Hifz mode (a toggle in the player): the page shows its frame, the surah headers and the ayah numbers, but not the
 * words. Each word appears once it has been recited (or is being recited), so the reciter recites from memory and
 * sees the page fill in behind them. A word flagged in this take (red or orange) shows too: it is where to look.
 *
 * What counts as recited is the take's own `revealed` set: the words the reciter went through, one after another.
 * A short skip (fast recitation: Tilawa can pass over a short word) fills in; a jump doesn't give the words away.
 */
export interface HifzLights {
  hidden?: boolean;
  /** "surah:ayah:display word" of each word recited in this take. */
  revealed: Set<string>;
  current: string | null;
  marks: Set<string>;
  warns: Set<string>;
}

/** Whether a word of the page stays hidden. `end`: the ayah number, always shown. */
export function hidden(l: HifzLights, w: { k: string; end: boolean }): boolean {
  return !!l.hidden && !w.end && w.k !== l.current && !l.revealed.has(w.k) && !l.marks.has(w.k) && !l.warns.has(w.k);
}

/** How many words a step forward may pass over and still count them as recited. */
export const SKIP = 2;

/** A place: ayah index (mushaf order) and display word. */
export type At = { i: number; w: number };

/**
 * The words recited going from `prev` to `cur`: `cur` itself, and the words between when it's a short step forward
 * (in the same ayah, or from the end of one ayah into the start of the next). `words(i)`: the word count of ayah i.
 */
export function passed(prev: At | null, cur: At, words: (i: number) => number): At[] {
  const out: At[] = [];
  if (prev && cur.i === prev.i && cur.w > prev.w && cur.w - prev.w <= SKIP + 1)
    for (let w = prev.w + 1; w < cur.w; w++) out.push({ i: cur.i, w });
  else if (prev && cur.i === prev.i + 1) {
    const left = words(prev.i) - 1 - prev.w; // words of the previous ayah not reached
    if (left + cur.w <= SKIP) {
      for (let w = prev.w + 1; w < words(prev.i); w++) out.push({ i: prev.i, w });
      for (let w = 0; w < cur.w; w++) out.push({ i: cur.i, w });
    }
  }
  out.push(cur);
  return out;
}
