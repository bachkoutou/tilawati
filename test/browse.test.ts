import { describe, expect, it } from "vitest";
import { playFrom, resumePlace } from "../src/tilawa-demo/browse";

// The user, 2026-12-15: a place chosen in the index opens it in reading mode (it no longer starts a recitation);
// ▶ then recites from there, as a new session.
describe("▶ from reading mode", () => {
  it("starts a new session at the place chosen in the index", () => {
    expect(playFrom({ browseAt: 812, browsePage: 140, inView: { page: 140, first: 800, placed: 140 }, view: "ready", active: "s1", latest: "s1", pausedAt: null })).toEqual({ fresh: true, at: 812 });
    expect(playFrom({ browseAt: 812, browsePage: 140, inView: { page: 140, first: 800, placed: 140 }, view: "idle", active: null, latest: null, pausedAt: null })).toEqual({ fresh: true, at: 812 });
  });
  it("swiped to another page since, starts from the page in view (the user, 2026-12-15)", () => {
    const inView = { page: 5, first: 24, placed: 2 };
    expect(playFrom({ browseAt: 7, browsePage: 2, inView, view: "ready", active: "s1", latest: "s1", pausedAt: null })).toEqual({ fresh: true, at: 24 });
    expect(playFrom({ browseAt: 30, browsePage: 5, inView, view: "ready", active: "s1", latest: "s1", pausedAt: null })).toEqual({ fresh: true, at: 30 });
  });
  it("otherwise continues the session just recited, or the latest one", () => {
    expect(playFrom({ browseAt: null, browsePage: null, inView: null, view: "ready", active: "s2", latest: "s1", pausedAt: null })).toEqual({ fresh: false, session: "s2", at: null, afterPause: false });
    expect(playFrom({ browseAt: null, browsePage: null, inView: null, view: "ready", active: null, latest: "s1", pausedAt: null })).toEqual({ fresh: false, session: "s1", at: null, afterPause: false });
    expect(playFrom({ browseAt: null, browsePage: null, inView: null, view: "idle", active: null, latest: null, pausedAt: null })).toEqual({ fresh: false, session: null, at: null, afterPause: false });
  });
  it("paused on that session, picks up where it paused", () => {
    expect(playFrom({ browseAt: null, browsePage: null, inView: null, view: "paused", active: "s2", latest: "s1", pausedAt: 40 })).toEqual({ fresh: false, session: "s2", at: 40, afterPause: true });
  });
});

describe("▶ after swiping away from the session's page (the user's report, 2026-12-15)", () => {
  // placed: the page the app last put in view; page: the one in view now.
  const swiped = { page: 9, first: 60, placed: 4 };
  it("continues the session from the top of the page in view, reading or paused", () => {
    expect(playFrom({ browseAt: null, browsePage: null, inView: swiped, view: "ready", active: "s1", latest: "s1", pausedAt: null })).toEqual({ fresh: false, session: "s1", at: 60, afterPause: false });
    expect(playFrom({ browseAt: null, browsePage: null, inView: swiped, view: "paused", active: "s1", latest: "s1", pausedAt: 33 })).toEqual({ fresh: false, session: "s1", at: 60, afterPause: false });
  });
  it("not swiped away (or back to it), continues where the session was", () => {
    const still = { page: 4, first: 20, placed: 4 };
    expect(playFrom({ browseAt: null, browsePage: null, inView: still, view: "paused", active: "s1", latest: "s1", pausedAt: 33 })).toEqual({ fresh: false, session: "s1", at: 33, afterPause: true });
    expect(playFrom({ browseAt: null, browsePage: null, inView: still, view: "ready", active: "s1", latest: "s1", pausedAt: null })).toEqual({ fresh: false, session: "s1", at: null, afterPause: false });
  });
});

describe("the index's hint", async () => {
  const { readFileSync } = await import("node:fs");
  it("says a place is opened to read, and ▶ recites from the page shown", () => {
    expect(readFileSync("index.html", "utf8")).toMatch(/data-i18n="index-hint">اختر موضعًا لتقرأه، ثم ▶ لتتلو من الصفحة المعروضة\./);
    const i18n = readFileSync("src/i18n-html.ts", "utf8");
    expect(i18n).toMatch(/"index-hint": \{ en: "Choose a place to read it; ▶ then recites from the page shown\."/);
  });
});

describe("the index from the top bar (the user's request, 2026-12-15)", async () => {
  const { readFileSync } = await import("node:fs");
  it("opens from the surah's name; the reader has no index icon", () => {
    const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
    expect(css).toMatch(/body\.reader-ui #btn-index \{ display: none; \}/);
    expect(css).toMatch(/body\.reader-ui \.place::after/); // the chevron that says it opens something
    const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
    expect(main).toMatch(/\$\("place"\)\.addEventListener\("click", openIndex\)/);
  });
});

describe("«recite a few words» (the user's report, 2026-12-15: it stayed over the page)", async () => {
  const { readFileSync } = await import("node:fs");
  it("goes once the place is found (a mistake's hint stays)", () => {
    const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
    expect(main).toMatch(/if \(locked && !this\.holding && !this\.guard\.isAway && \$\("hint"\)\.dataset\.tone !== "error"\) \$\("hint"\)\.hidden = true;/);
  });
});

describe("the release review (2026-12-16): ▶ after a swipe, through start()", async () => {
  const { readFileSync } = await import("node:fs");
  const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
  const reader = readFileSync("src/tilawa-demo/reader.ts", "utf8");
  it("the take resumes at the page swiped to, not the session's last word", () => {
    // last: the session's last word (mushaf index); at: the place asked for; afterPause: ▶ right after a pause, unswiped;
    // lastOnView: that word's page is the one in view. Swiped: the page in view only, Tilawa finds the place on it (review 2).
    expect(resumePlace(40, 60, false, false)).toEqual({ at: null, fromLast: false });
    expect(resumePlace(40, 33, true, true)).toEqual({ at: 40, fromLast: true });
    expect(resumePlace(40, null, false, true)).toEqual({ at: 40, fromLast: true });
    expect(resumePlace(null, 60, false, false)).toEqual({ at: null, fromLast: false }); // a new session: Tilawa finds the place
    // Review 2: paused on a page swiped to before Tilawa found the place: ▶ stays on it, never back to the old word.
    expect(resumePlace(40, 60, true, false)).toEqual({ at: null, fromLast: false });
    // Review 3: a page away counts as the last word's (shown a page ahead at a page's end) only if the take found its place.
    expect(main).toContain("resumePlace(lastAt, at, afterPause, lastAt !== null && (reader === null || (lastFound ? Math.abs(reader.page(lastAt) - reader.current) <= 1 : reader.page(lastAt) === reader.current)));");
    expect(main).toMatch(/take = null;\n  lastFound = t\.view\.last !== null;/);
    expect(main).toMatch(/start\(lastStart\.passage, undefined, lastStart\.sessionId, lastStart\.at, lastStart\.afterPause\)/);
  });
  it("▶ after a pause resumes only that session, never an older one", () => {
    // Review 4: paused before anything was saved (no session yet), ▶ keeps the place chosen in the index.
    expect(playFrom({ browseAt: null, browsePage: null, inView: null, view: "paused", active: null, latest: null, pausedAt: 812 })).toEqual({ fresh: false, session: null, at: 812, afterPause: true });
    expect(main).toMatch(/view: "paused", active: activeSessionId && getSession\(activeSessionId\) \? activeSessionId : null, latest: null,/);
  });
  it("pages turned with the arrow keys count as the reader's own", () => {
    expect(reader).toMatch(/void go\(at \+ \(e\.key === "ArrowLeft" \? 1 : -1\), true, false\)/);
    expect(reader).toMatch(/if \(byApp\) placed = p;/);
  });
  it("away with checking off, the calm «go back» hint stays until the reciter returns", () => {
    expect(main).toMatch(/if \(locked && !this\.holding && !this\.guard\.isAway && \$\("hint"\)\.dataset\.tone !== "error"\) \$\("hint"\)\.hidden = true;/);
  });
});
