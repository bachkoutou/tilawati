import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeEarly, HarakatWatch, judge, parseReference, TOKENS, type EarlyToken, type Warning, type Words } from "../src/harakat";

// Tilawa's reference (the sounds expected for each word), as the app gets it: one line per ayah, words split by "|".
const ref = JSON.parse(readFileSync("node_modules/@tilawa/core/assets/ref-v3.json", "utf8")) as { ayahs: { s: number; a: number; w: string[]; p: string }[] };
const flat: { s: number; a: number; w: number; sounds: string; text: string }[] = [];
for (const x of ref.ayahs) x.p.split("|").forEach((p, i) => flat.push({ s: x.s, a: x.a, w: i + 1, sounds: p, text: x.w[i] }));
const words: Words = { count: flat.length, sounds: (i) => flat[i]?.sounds ?? null };
const indexOf = (s: number, a: number, w: number) => flat.findIndex((x) => x.s === s && x.a === a && x.w === w);
/** "1:5:2 haraka" (نعبد): surah, ayah, word. */
const name = (w: Warning) => `${flat[w.word].s}:${flat[w.word].a}:${flat[w.word].w} ${w.kind}`;

/** A report's early line: `f:tok`, `(p)` when under .6 sure, `/v.p` the runner-up vowel. */
function parseEarly(line: string): EarlyToken[] {
  return line.split(" ").filter(Boolean).map((t) => {
    const m = /^(\d+):(\S)(?:\(([.\d]+)\))?(?:\/(\S)([.\d]+))?$/.exec(t)!;
    const p = m[3] ? Number(m[3]) : 0.9;
    const vowels: Record<string, number> = { [m[2]]: p };
    if (m[4]) vowels[m[4]] = Number(m[5]);
    return { frame: Number(m[1]), tok: m[2], p, vowels };
  });
}

const fixtures = JSON.parse(readFileSync("test/fixtures/recitations.json", "utf8")) as Record<string, { places: string; early: string }>;

/** Replays a recorded take: the early tokens as they came, each lock in turn, then the end. */
function replay(key: string): string[] {
  const f = fixtures[key];
  const early = parseEarly(f.early);
  const watch = new HarakatWatch(words);
  const out: Warning[] = [];
  let k = 0;
  for (const p of f.places.split(" | ")) {
    const [t, ref] = p.split(" ");
    const ms = parseFloat(t) * 1000;
    const [s, a, w] = ref.split(":").map(Number);
    const upTo = ms / 40 + 10; // the early layer runs a little ahead of the lock
    const batch: EarlyToken[] = [];
    while (k < early.length && early[k].frame <= upTo) batch.push(early[k++]);
    watch.add(batch);
    out.push(...watch.lock(indexOf(s, a, w), ms));
  }
  watch.add(early.slice(k));
  out.push(...watch.finish());
  return out.map(name);
}

describe("HarakatWatch on real recitations", () => {
  it("says nothing on al-Fatiha recited correctly", () => {
    expect(replay("fatiha-clean")).toEqual([]);
  });

  it("finds the deliberate harakat and madd mistakes in al-Fatiha", () => {
    const got = replay("fatiha-errors");
    // الحِمد، الرَّحِم، نعبَد، نُستعين
    expect(got).toEqual(expect.arrayContaining(["1:2:1 haraka", "1:3:2 madd", "1:5:2 haraka", "1:5:4 haraka"]));
    expect(got.length).toBeLessThanOrEqual(6); // a false warning or two at most
  });

  it("finds تُعقلون in an-Nur 61, and judges nothing before where the reciter began (word 26)", () => {
    const got = replay("nur-61");
    expect(got).toEqual(expect.arrayContaining(["24:61:76 haraka"]));
    expect(got.filter((w) => Number(w.split(" ")[0].split(":")[2]) < 26)).toEqual([]);
  });
});

describe("HarakatWatch locks", () => {
  // Al-Fatiha 1:2: ءaلحaمدu|لiلAهi|رaبi|لعAلaمIن, said with الحِمد (frames 10…).
  const said = "ءaلحiمدulilAهiرaبiلعAلaمIن".replace("lil", "لiل");
  const tokens = (from: number) => [...said].map((tok, k) => ({ frame: from + 2 * k, tok, p: 0.9, vowels: { [tok]: 0.9 } }));

  it("keeps the sounds of a word the tracker skipped", () => {
    const w = new HarakatWatch(words);
    const i = indexOf(1, 2, 1);
    w.add(tokens(10));
    expect(w.lock(i, 0)).toEqual([]);
    expect(w.lock(i + 1, 24 * 40)).toEqual([]);
    // Word i+2 is never locked: the next lock is i+3.
    expect(w.lock(i + 3, 50 * 40).map(name)).toEqual(["1:2:1 haraka"]);
  });

  it("judges nothing when the sounds don't line up up to the place", () => {
    const w = new HarakatWatch(words);
    w.add(tokens(10));
    // Locked far away from what was said: nothing matches there.
    expect(w.lock(indexOf(2, 255, 10), 60 * 40)).toEqual([]);
    expect(w.finish()).toEqual([]);
  });
});

describe("judge", () => {
  const tok = (t: string, p: number, vowels: Record<string, number>): EarlyToken => ({ frame: 0, tok: t, p, vowels });
  it("flags another short vowel heard clearly, or a madd heard short", () => {
    expect(judge("u", tok("a", 0.9, { a: 0.9, u: 0.05 }))).toBe("haraka");
    expect(judge("I", tok("i", 0.8, { i: 0.8, I: 0.1 }))).toBe("madd");
    expect(judge("I", tok("a", 0.7, { a: 0.7, I: 0.1 }))).toBe("haraka");
  });
  it("lets doubt go", () => {
    expect(judge("u", tok("a", 0.45, { a: 0.45 }))).toBeNull(); // not sure of what it heard
    expect(judge("A", tok("a", 0.6, { a: 0.6, A: 0.4 }))).toBeNull(); // the madd was close
    expect(judge("u", tok("u", 0.9, {}))).toBeNull();
    expect(judge("a", tok("A", 0.9, {}))).toBeNull(); // a longer vowel isn't flagged
  });
});

describe("decodeEarly", () => {
  it("merges runs, skips blanks, keeps how sure each run was of each vowel, across chunks", () => {
    const vocab = TOKENS.length + 1;
    const id = (t: string) => (t === "_" ? 0 : TOKENS.indexOf(t) + 1);
    const row = (probs: Record<string, number>) => {
      const r = new Array(vocab).fill(Math.log(1e-6));
      for (const [t, p] of Object.entries(probs)) r[id(t)] = Math.log(p);
      return r;
    };
    const carry = { prev: -1, open: null };
    const a = decodeEarly({ startFrame: 10, nFrames: 2, vocab, inter1: [row({ ب: 0.9 }), row({ u: 0.6, a: 0.3 })].flat() }, carry);
    const b = decodeEarly({ startFrame: 12, nFrames: 2, vocab, inter1: [row({ u: 0.8, a: 0.1 }), row({ _: 0.9 })].flat() }, carry);
    expect(a.map((t) => t.tok)).toEqual(["ب", "u"]);
    expect(b).toEqual([]); // the same "u" goes on
    expect(a[1].p).toBeCloseTo(0.8);
    expect(a[1].vowels.a).toBeCloseTo(0.3);
  });
});

describe("parseReference", () => {
  it("numbers the words in order and goes both ways between place and index", () => {
    const r = parseReference("1:1\tبiسمi|لAهi\n1:2\tءaلحaمدu|لiلAهi|رaبi\n");
    expect(r.count).toBe(5);
    expect(r.index(1, 2, 3)).toBe(4);
    expect(r.sounds(4)).toBe("رaبi");
    expect(r.place(2)).toEqual({ surah: 1, ayah: 2, word: 1 });
    expect(r.index(9, 9, 1)).toBe(-1);
  });
});
