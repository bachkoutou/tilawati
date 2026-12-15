import { describe, expect, it } from "vitest";
import { playFrom } from "../src/tilawa-demo/browse";

// The user, 2026-12-15: a place chosen in the index opens it in reading mode (it no longer starts a recitation);
// ▶ then recites from there, as a new session.
describe("▶ from reading mode", () => {
  it("starts a new session at the place chosen in the index", () => {
    expect(playFrom({ browseAt: 812, view: "ready", active: "s1", latest: "s1", pausedAt: null })).toEqual({ fresh: true, at: 812 });
    expect(playFrom({ browseAt: 812, view: "idle", active: null, latest: null, pausedAt: null })).toEqual({ fresh: true, at: 812 });
  });
  it("otherwise continues the session just recited, or the latest one", () => {
    expect(playFrom({ browseAt: null, view: "ready", active: "s2", latest: "s1", pausedAt: null })).toEqual({ fresh: false, session: "s2", at: null, afterPause: false });
    expect(playFrom({ browseAt: null, view: "ready", active: null, latest: "s1", pausedAt: null })).toEqual({ fresh: false, session: "s1", at: null, afterPause: false });
    expect(playFrom({ browseAt: null, view: "idle", active: null, latest: null, pausedAt: null })).toEqual({ fresh: false, session: null, at: null, afterPause: false });
  });
  it("paused on that session, picks up where it paused", () => {
    expect(playFrom({ browseAt: null, view: "paused", active: "s2", latest: "s1", pausedAt: 40 })).toEqual({ fresh: false, session: "s2", at: 40, afterPause: true });
  });
});
