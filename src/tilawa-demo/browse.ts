/**
 * Tilawati: reading and reciting (the user, 2026-12-15). A place chosen in the index opens it in reading mode, never a
 * recitation at once; ▶ then recites from there, as a new session, or from the top of the page in view if the reader
 * swiped to another since. Swiped away from the session's page, ▶ goes on with the session from the page in view. Without such a place, ▶ continues the session just
 * recited, or the latest one, and after a pause on it, from where it paused.
 */
export type Play = { fresh: true; at: number } | { fresh: false; session: string | null; at: number | null; afterPause: boolean };

export function playFrom(o: {
  browseAt: number | null;
  browsePage: number | null;
  /** The page in view, its first ayah (mushaf order), and the page the app last put in view; null when unknown. */
  inView: { page: number; first: number; placed: number } | null;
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
  // Swiped away from the page the app showed (the user's report, 2026-12-15): the session goes on from the top of the
  // page in view, reading or paused.
  const resting = o.view === "ready" || o.view === "idle" || o.view === "paused";
  if (resting && o.inView && o.inView.page !== o.inView.placed) return { fresh: false, session, at: o.inView.first, afterPause: false };
  // Paused on that session, or on a take that saved nothing yet (none, review 4): where it paused.
  const afterPause = o.view === "paused" && session === o.active;
  return { fresh: false, session, at: afterPause ? o.pausedAt : null, afterPause };
}

/**
 * Where a take resumes a session (the release review, 2026-12-16): the session's last word, the take going on from it
 * (`fromLast`: its «go back» names it), unless the reader swiped away from it, or after a pause the page in view is no
 * longer its page (a take begun on a page swiped to, paused before Tilawa found the place): then none, the page in view
 * stays and Tilawa finds the place on it. A new session (no last word) has none either.
 */
export function resumePlace(last: number | null, at: number | null, afterPause: boolean, lastOnView: boolean): { at: number | null; fromLast: boolean } {
  const none = { at: null, fromLast: false };
  if (last === null) return none;
  if (!afterPause && at !== null) return none; // swiped: start() shows `at`
  if (afterPause && !lastOnView) return none;
  return { at: last, fromLast: true };
}
