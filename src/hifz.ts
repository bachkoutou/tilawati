/**
 * Hifz mode (a toggle in the player): the page shows its frame, the surah headers and the ayah numbers, but not the
 * words. Each word appears once it has been recited (or is being recited), so the reciter recites from memory and
 * sees the page fill in behind them. A word flagged in this take (red or orange) shows too: it is where to look.
 */
export interface HifzLights {
  hidden?: boolean;
  said: Set<string>;
  current: string | null;
  marks: Set<string>;
  warns: Set<string>;
}

/** Whether a word of the page stays hidden. `end`: the ayah number, always shown. */
export function hidden(l: HifzLights, w: { k: string; end: boolean }): boolean {
  return !!l.hidden && !w.end && w.k !== l.current && !l.said.has(w.k) && !l.marks.has(w.k) && !l.warns.has(w.k);
}
