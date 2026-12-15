/**
 * Tilawati: reading and reciting (the user, 2026-12-15). A place chosen in the index opens it in reading mode, never a
 * recitation at once; ▶ then recites from there, as a new session, or from the top of the page in view if the reader
 * swiped to another since. Without such a place, ▶ continues the session just
 * recited, or the latest one, and after a pause on it, from where it paused.
 */
export type Play = { fresh: true; at: number } | { fresh: false; session: string | null; at: number | null; afterPause: boolean };

export function playFrom(o: {
  browseAt: number | null;
  browsePage: number | null;
  /** The page in view and its first ayah (mushaf order); null when unknown. */
  inView: { page: number; first: number } | null;
  view: string;
  active: string | null;
  latest: string | null;
  pausedAt: number | null;
}): Play {
  if (o.browseAt !== null && (o.view === "ready" || o.view === "idle")) {
    const moved = o.inView !== null && o.inView.page !== o.browsePage;
    return { fresh: true, at: moved ? o.inView!.first : o.browseAt };
  }
  const session = o.active ?? o.latest;
  const afterPause = o.view === "paused" && session !== null && session === o.active;
  return { fresh: false, session, at: afterPause ? o.pausedAt : null, afterPause };
}
