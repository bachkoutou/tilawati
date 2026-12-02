import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildReport, clearReports, earlyLine, fullReport, heardLine, loadReports, saveReport, TOKENS } from "../src/diagnostics";

const id = (t: string) => TOKENS.indexOf(t) + 1;

beforeEach(() => localStorage.clear());

describe("heardLine", () => {
  it("writes each token with its frame, its length when held, and doubts", () => {
    const line = heardLine([{ frameMs: 40, phonemes: [
      { p: "ب", start: 10, end: 10, conf: 0.9 },
      { p: "A", start: 12, end: 17, conf: 0.8 },
      { p: "س", start: 19, end: 19, conf: 0.3 },
    ] }]);
    expect(line).toBe("10:ب 12:A^6 19:س?");
  });

  it("adds the other vowels the model weighed, at the frame it was surest", () => {
    const k = 3;
    // frames 20, 21: at 21 the model is surest of "u" (0.7), with "a" at 0.25 and "ب" at 0.05.
    const ids = [id("u"), id("a"), 0, id("u"), id("a"), id("ب")];
    const probs = [0.5, 0.4, 0.1, 0.7, 0.25, 0.05];
    const line = heardLine([{ frameMs: 40, phonemes: [{ p: "u", start: 20, end: 21, conf: 0.7 }], posteriors: { k, startFrame: 20, nFrames: 2, ids, probs } }]);
    expect(line).toBe("20:u^2{a.25}");
  });
});

describe("earlyLine", () => {
  it("reads the early layer frame by frame: blanks skipped, repeats merged, doubts and runner-up vowels", () => {
    const vocab = TOKENS.length + 1;
    const row = (probs: Record<string, number>) => {
      const r = new Array(vocab).fill(Math.log(1e-6));
      for (const [t, p] of Object.entries(probs)) r[t === "_" ? 0 : id(t)] = Math.log(p);
      return r;
    };
    const inter1 = [row({ ل: 0.9 }), row({ ل: 0.8 }), row({ _: 0.9 }), row({ i: 0.74, a: 0.25 }), row({ م: 0.5, _: 0.4 })].flat();
    expect(earlyLine([{ frameMs: 40, phonemes: [], heads: { startFrame: 30, nFrames: 5, vocab, inter1 } }])).toBe("30:ل^2 33:i/a.25 34:م(.5)");
  });

  it("adds the shadda head's P(geminated) to consonants, and long silences", () => {
    const vocab = TOKENS.length + 1;
    const row = (probs: Record<string, number>) => {
      const r = new Array(vocab).fill(Math.log(1e-6));
      for (const [t, p] of Object.entries(probs)) r[t === "_" ? 0 : id(t)] = Math.log(p);
      return r;
    };
    const rows = [row({ ب: 0.9 }), row({ ب: 0.9 }), ...Array(7).fill(row({ _: 0.9 })), row({ u: 0.9 })];
    // 20 ms frames: two per 40 ms frame, from 2 x 10 = 20.
    const gem = [0.1, 0.83, 0.4, 0.2, ...Array(16).fill(0)];
    const line = earlyLine([{ frameMs: 40, phonemes: [], heads: { startFrame: 10, nFrames: 10, vocab, inter1: rows.flat(), aux: { startFrame: 20, nFrames: 20, gem } } }]);
    expect(line).toBe("10:ب^2~.83 _7 19:u");
    // A silence at the very end shows too.
    const tail = earlyLine([{ frameMs: 40, phonemes: [], heads: { startFrame: 0, nFrames: 8, vocab, inter1: [row({ u: 0.9 }), ...Array(7).fill(row({ _: 0.9 }))].flat() } }]);
    expect(tail).toBe("0:u _7");
  });
});

describe("reports when storage is full", () => {
  it("drops the oldest reports one by one until the new one fits", () => {
    saveReport("a");
    saveReport("b");
    const real = Storage.prototype.setItem;
    let fails = 1;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (fails-- > 0) throw new DOMException("full", "QuotaExceededError");
      real.call(this, k, v);
    });
    saveReport("c");
    spy.mockRestore();
    expect(loadReports()).toEqual(["b", "c"]);
  });
});

describe("reports", () => {
  const log = { startedAt: 0, seconds: 61.4, model: "lite", mode: "free", recited: ["2:1", "2:2"], checker: ["3.1s confirmed wrong_word 2:2:1"], places: ["1.0s 2:1:1"], evidence: [] };

  it("builds a readable report", () => {
    const r = buildReport(log);
    expect(r).toContain("61s");
    expect(r).toContain("recited: 2:1 2:2");
    expect(r).toContain("wrong_word 2:2:1");
    expect(r).toContain("heard (frame=40ms): -");
    expect(r).toContain("early: -");
  });

  it("says how the microphone's sound came through, when known", () => {
    expect(buildReport(log)).not.toContain("mic:");
    expect(buildReport({ ...log, mic: "levels 0 (0 above -50 dB)" })).toContain("\nmic: levels 0 (0 above -50 dB)\n");
  });

  it("keeps the latest takes and clears them", () => {
    for (let i = 0; i < 12; i++) saveReport(`take ${i}`);
    expect(loadReports()).toHaveLength(6);
    expect(loadReports()[5]).toBe("take 11");
    expect(fullReport("v1")).toContain("take 11");
    clearReports();
    expect(loadReports()).toEqual([]);
  });
});
