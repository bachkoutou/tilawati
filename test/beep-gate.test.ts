// The beep waits until a mistake is sure (the user's decision, 2026-12-11): it beeped for mistakes the engine then took
// back as unsure, the red gone but the beep heard.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BeepGate, SURE_MS } from "../src/beep-gate";

let beeps: string[];
let gate: BeepGate;
beforeEach(() => {
  vi.useFakeTimers();
  beeps = [];
  gate = new BeepGate((id) => beeps.push(id));
});

describe("BeepGate", () => {
  it("beeps once a suspected mistake is confirmed, and only once", () => {
    gate.suspected("a");
    expect(beeps).toEqual([]);
    gate.confirmed("a");
    expect(beeps).toEqual(["a"]);
    vi.advanceTimersByTime(SURE_MS * 2);
    gate.confirmed("a");
    expect(beeps).toEqual(["a"]);
  });

  it("beeps for a mistake still standing after a while, confirmed or not", () => {
    gate.suspected("a");
    vi.advanceTimersByTime(SURE_MS);
    expect(beeps).toEqual(["a"]);
  });

  it("never beeps for one taken back before then", () => {
    gate.suspected("a");
    vi.advanceTimersByTime(SURE_MS / 2);
    gate.takenBack("a");
    vi.advanceTimersByTime(SURE_MS * 2);
    expect(beeps).toEqual([]);
  });

  it("beeps at once for a mistake that comes confirmed", () => {
    gate.confirmed("b");
    expect(beeps).toEqual(["b"]);
  });

  it("forgets what is waiting when the take ends", () => {
    gate.suspected("a");
    gate.clear();
    vi.advanceTimersByTime(SURE_MS * 2);
    expect(beeps).toEqual([]);
  });
});
