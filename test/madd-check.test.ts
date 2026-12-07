import { describe, expect, it } from "vitest";
import { MaddWatch, spans, type MaddAyahs } from "../src/madd-check";

const TOKENS = "|ءبتثجحخدذرزسشصضطظعغفقكلمنهويںaiuAIU~";
const id = (c: string) => (c === "_" ? 0 : TOKENS.indexOf(c) + 1);

/** Timing rows (20 ms): each frame sure of its sound. */
function rows(seq: [string, number][]): Float64Array[] {
  const out: Float64Array[] = [];
  for (const [c, n] of seq)
    for (let k = 0; k < n; k++) {
      const r = new Float64Array(38).fill(Math.log(0.1 / 37));
      r[id(c)] = Math.log(0.9);
      out.push(r);
    }
  return out;
}

// «بِمَآ أُنزِلَ شَيْءٍ»: the alif of «بما» is munfasil (index 3), the ya of «شيء» leen before a hamza (15).
const P = "بiمA|ءuنزiلa|شaيءiن";
const AYAHS: MaddAyahs = { "2:4": [P, [[3, "m"], [15, "l"]]] };

/** The ayah recited: consonants 4 frames, short vowels 5, the munfasil alif and the leen ya as given. */
function recite(alif: number, ya: number): [string, number][] {
  const seq: [string, number][] = [["_", 20]];
  for (let i = 0; i < P.length; i++) {
    const c = P[i];
    seq.push([c, c === "|" ? 2 : i === 3 ? alif : i === 15 ? ya : "aiu".includes(c) ? 5 : 4]);
  }
  seq.push(["_", 30]);
  return seq;
}

function take(alif: number, ya: number) {
  const watch = new MaddWatch(AYAHS, { leenMin: 2, minShorts: 1 });
  const r = rows(recite(alif, ya));
  const timing = new Float64Array(r.length * 38);
  r.forEach((row, f) => timing.set(row, f * 38));
  watch.addTiming({ vocab: 38, aux: { startFrame: 0, nFrames: r.length, timing } });
  const ms = r.length * 20;
  const found = [1, 2, 3].flatMap((w) => watch.lock({ surah: 2, ayah: 4, word: w }, (ms * w) / 3));
  return { watch, found: [...found, ...watch.finish(ms)] };
}

describe("spans", () => {
  it("times each sound from its start to the next sound's, with filler around", () => {
    const sp = spans(rows([["_", 10], ["ب", 4], ["a", 6], ["ء", 3], ["_", 10]]), [id("ب"), id("a"), id("ء")]);
    expect(sp).toEqual([4, 6, 3]);
  });
});

describe("the madd check", () => {
  it("a leen before a hamza held short (the Hafs way) is orange; held long (Warsh's 4 or 6) is not", () => {
    expect(take(75, 5).found.map((f) => [f.location.word, f.kind])).toEqual([[3, "leen"]]);
    expect(take(75, 20).found).toEqual([]);
  });

  it("munfasil is judged over the recitation, not word by word: Warsh's 6 counts pass, Hafs's 4-5 are noted", () => {
    expect(take(75, 20).watch.summary({ minCount: 1, min: 11.5 })).toMatchObject({ count: 1, short: false });
    expect(take(40, 20).watch.summary({ minCount: 1, min: 11.5 })).toMatchObject({ count: 1, short: true });
    expect(take(40, 20).watch.summary({ minCount: 2, min: 11.5 })).toBeNull(); // too few to say
  });

  it("tells the diagnostic report every site timed, with its length in short vowels", () => {
    const watch = new MaddWatch(AYAHS, { leenMin: 2, minShorts: 1 });
    const seen: string[] = [];
    watch.onSite = (k, kind, ratio) => seen.push(`${k} ${kind} ${ratio.toFixed(1)}`);
    const r = rows(recite(75, 20));
    const timing = new Float64Array(r.length * 38);
    r.forEach((row, f) => timing.set(row, f * 38));
    watch.addTiming({ vocab: 38, aux: { startFrame: 0, nFrames: r.length, timing } });
    [1, 2, 3].forEach((w) => watch.lock({ surah: 2, ayah: 4, word: w }, (r.length * 20 * w) / 3));
    watch.finish(r.length * 20);
    expect(seen).toEqual(["2:4:1 m 15.4", "2:4:3 l 4.0"]);
  });

  it("times only words the reciter was followed through: none before the first lock, not the last word reached, none twice", () => {
    const watch = new MaddWatch(AYAHS, { leenMin: 2, minShorts: 1 });
    const seen: string[] = [];
    watch.onSite = (k, kind) => seen.push(`${k} ${kind}`);
    const r = rows(recite(75, 5));
    const timing = new Float64Array(r.length * 38);
    r.forEach((row, f) => timing.set(row, f * 38));
    watch.addTiming({ vocab: 38, aux: { startFrame: 0, nFrames: r.length, timing } });
    const ms = r.length * 20;
    // Resumed at word 2: word 1 was not followed here, and word 2 is the last reached (word 3 never said).
    expect(watch.lock({ surah: 2, ayah: 4, word: 2 }, ms)).toEqual([]);
    expect(watch.finish(ms)).toEqual([]);
    expect(seen).toEqual([]);
  });

  it("a passage recited again is not timed again", () => {
    const watch = new MaddWatch(AYAHS, { leenMin: 2, minShorts: 1 });
    const r = rows(recite(75, 20));
    const timing = new Float64Array(r.length * 38);
    r.forEach((row, f) => timing.set(row, f * 38));
    watch.addTiming({ vocab: 38, aux: { startFrame: 0, nFrames: r.length, timing } });
    const ms = r.length * 20;
    for (let pass = 0; pass < 2; pass++) {
      [1, 2, 3].forEach((w) => watch.lock({ surah: 2, ayah: 4, word: w }, (ms * w) / 3));
      watch.lock({ surah: 2, ayah: 5, word: 1 }, ms);
    }
    expect(watch.munfasil.length).toBe(1);
  });

  it("judges nothing until it has heard enough short vowels to know the reciter's pace", () => {
    const watch = new MaddWatch(AYAHS, { leenMin: 2, minShorts: 50 });
    const r = rows(recite(75, 5));
    const timing = new Float64Array(r.length * 38);
    r.forEach((row, f) => timing.set(row, f * 38));
    watch.addTiming({ vocab: 38, aux: { startFrame: 0, nFrames: r.length, timing } });
    expect([1, 2, 3].flatMap((w) => watch.lock({ surah: 2, ayah: 4, word: w }, w * 300)).concat(watch.finish(r.length * 20))).toEqual([]);
  });
});
