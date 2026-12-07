import { readFileSync } from "node:fs";
import { annotate } from "../src/phonemes";
import { describe, expect, it } from "vitest";
import { AYAH_END_MIN, decodeEarly, EXPECTED_MAX, HarakatWatch, judge, judgeLast, parseReference, PAUSE_MS, TOKENS, type EarlyToken, type Warning, type Words } from "../src/harakat";

// Tilawa's reference (the sounds expected for each word), as the app gets it: one line per ayah, words split by "|".
const ref = JSON.parse(readFileSync("node_modules/@tilawa/core/assets/ref-v3.json", "utf8")) as { ayahs: { s: number; a: number; w: string[]; p: string }[] };
const flat: { s: number; a: number; w: number; sounds: string; text: string }[] = [];
for (const x of ref.ayahs) x.p.split("|").forEach((p, i) => flat.push({ s: x.s, a: x.a, w: i + 1, sounds: p, text: x.w[i] }));
// phonemes.txt as vite.config.ts builds it (with each word's marks, see src/phonemes.ts).
const words: Words = parseReference(ref.ayahs.map((x) => { const p = x.p.split("|"); return `${x.s}:${x.a}\t${p.map((q, i) => annotate(x.w[i], q, i === p.length - 1)).join("|")}`; }).join("\n"));
const longAtStop = (i: number) => !!words.longAtStop?.(i);
const indexOf = (s: number, a: number, w: number) => flat.findIndex((x) => x.s === s && x.a === a && x.w === w);
/** "1:5:2 haraka" (نعبد): surah, ayah, word. */
const name = (w: Warning) => `${flat[w.word].s}:${flat[w.word].a}:${flat[w.word].w} ${w.kind}`;

/** A report's early line: `f:tok`, `(p)` when under .6 sure, `/v.p` the runner-up vowel. */
function parseEarly(line: string): EarlyToken[] {
  return line.split(" ").filter((t) => t && !t.startsWith("_")).map((t) => {
    const m = /^(\d+):(\S)(?:\^\d+)?(?:\(([.\d]+)\))?(?:\/(\S)([.\d]+))?(?:~[.\d]+)?$/.exec(t)!;
    const p = m[3] ? Number(m[3]) : 0.9;
    const vowels: Record<string, number> = { [m[2]]: p };
    if (m[4]) vowels[m[4]] = Number(m[5]);
    return { frame: Number(m[1]), tok: m[2], p, vowels };
  });
}

const fixtures = JSON.parse(readFileSync("test/fixtures/recitations.json", "utf8")) as Record<string, { places: string; early: string }>;

/** Replays a recorded take: the early tokens as they came, each lock in turn, then the end. */
function replay(key: string, log = false, times: string[] = []): string[] {
  const f = fixtures[key];
  const early = parseEarly(f.early);
  const watch = new HarakatWatch(words);
  const out: Warning[] = [];
  let k = 0, clock = 0;
  for (const p of f.places.split(" | ")) {
    const [t, ref] = p.split(" ");
    const ms = parseFloat(t) * 1000;
    const [s, a, w] = ref.split(":").map(Number);
    const upTo = ms / 40 + 10; // the early layer runs a little ahead of the lock
    const batch: EarlyToken[] = [];
    // Time going by until this lock, as the engine's events come (every 320 ms), the early layer a little ahead.
    for (; clock < ms; clock += 320) {
      const now: EarlyToken[] = [];
      while (k < early.length && early[k].frame <= clock / 40 + 10) now.push(early[k++]);
      watch.add(now);
      const got = watch.settle(clock);
      for (const g of got) times.push(`${(clock / 1000).toFixed(1)}s ${name(g)}`);
      if (log) for (const g of got) console.log(`${(clock / 1000).toFixed(1)}s pause: ${name(g)}`);
      out.push(...got);
    }
    while (k < early.length && early[k].frame <= upTo) batch.push(early[k++]);
    watch.add(batch);
    const got = watch.lock(indexOf(s, a, w), ms);
    for (const g of got) times.push(`${t} ${name(g)}`);
    if (log) for (const g of got) console.log(`${t} at ${ref}: ${name(g)}`);
    out.push(...got);
  }
  watch.add(early.slice(k));
  out.push(...watch.finish());
  lastWarnings = out;
  return out.map(name);
}
let lastWarnings: Warning[] = [];

describe("HarakatWatch on real recitations", () => {
  it("says nothing on al-Fatiha recited correctly", () => {
    expect(replay("fatiha-clean")).toEqual([]);
  });

  it("says what the word was heard as, whole (for the reciter's list)", () => {
    replay("fatiha-errors");
    const at = (key: string) => lastWarnings.find((w) => name(w) === key)!;
    expect([at("1:5:2 haraka").expectedWord, at("1:5:2 haraka").heardWord]).toEqual(["نaعبuدu", "نaعبaدu"]);
    expect([at("1:3:2 madd").expectedWord, at("1:3:2 madd").heardWord]).toEqual(["رaحIم", "رaحiم"]);
  });

  it("finds the deliberate harakat and madd mistakes in al-Fatiha", () => {
    const got = replay("fatiha-errors");
    // الحِمد، الرَّحِم، نعبَد، نُستعين
    expect(got).toEqual(expect.arrayContaining(["1:2:1 haraka", "1:3:2 madd", "1:5:2 haraka", "1:5:4 haraka"]));
    expect(got.length).toBeLessThanOrEqual(8); // a false warning or two at most (الرحمن، مالك: unsure)
  });

  it("finds the added and shortened madds of a recitation on the iPhone, a moment after each word", () => {
    const log: string[] = [];
    const got = replay("fatiha-added", false, log);
    // الصراطا، المستقِم، صراطا، الذِن، عليهمو، الضالِن، لَم
    expect(got).toEqual(expect.arrayContaining(["1:6:2 added", "1:6:3 madd", "1:7:1 added", "1:7:2 madd", "1:7:4 added", "1:7:9 madd", "2:1:1 madd"]));
    expect(got.length).toBeLessThanOrEqual(8);
    // Before the next ayah: الضالين (said at 35s) by 38s, not after al-Baqara's page is up (41s).
    expect(log.find((l) => l.endsWith("1:7:9 madd"))).toMatch(/^3[5-8]\./);
  });

  it("finds case endings said as another vowel (فيهُ، أنزلُو twice), without a stop being one", () => {
    const got = replay("baqara-endings");
    // لَمُو for الٓمٓ, الكُتُب, رُيب, فيهُ, أنزلُو twice, يوقنونو (its ending is "a" going on): nothing else.
    expect(got.sort()).toEqual(["2:1:1 madd", "2:2:2 haraka", "2:2:4 haraka", "2:2:5 haraka", "2:4:12 haraka", "2:4:4 haraka", "2:4:7 haraka"]);
  });

  it("finds an ending said before starting again, an ayah's last word going on, and a madd added inside a word", () => {
    // فيهُ, ويقيمونِ (then إِ… to start again), الصلاةِ, قبلكُم, بالآخرةَ, يوقنونُ (ayah end), هودى.
    expect(replay("baqara-endings-2").sort()).toEqual(["2:2:5 haraka", "2:3:4 haraka", "2:3:5 haraka", "2:4:10 haraka", "2:4:12 haraka", "2:4:9 haraka", "2:5:3 added"]);
  });

  it("finds every ending the model heard changed, the right one still a little likely (يؤمنونُ: a .27)", () => {
    // ذلكُ, الكتابِ, رُيب, يؤمنونُ, ويقيمونُ, الصلاةِ, إليكُم, قبلكُم, وبالآخرةُ.
    expect(replay("baqara-endings-3").sort()).toEqual(["2:2:1 haraka", "2:2:2 haraka", "2:2:4 haraka", "2:3:2 haraka", "2:3:4 haraka", "2:3:5 haraka", "2:4:10 haraka", "2:4:5 haraka", "2:4:9 haraka"]);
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

  it("judges a word once the next one starts", () => {
    const w = new HarakatWatch(words);
    const i = indexOf(1, 2, 1);
    w.add(tokens(10));
    expect(w.lock(i, 0)).toEqual([]);
    expect(w.lock(i + 1, 30 * 40).map(name)).toEqual(["1:2:1 haraka"]);
  });

  it("judges the word the reciter paused on, once nothing has been said for a while", () => {
    const w = new HarakatWatch(words);
    const i = indexOf(1, 2, 1);
    // Only الحِمد, then a stop.
    w.add([...said.slice(0, 8)].map((tok, k) => ({ frame: 10 + 2 * k, tok, p: 0.9, vowels: { [tok]: 0.9 } })));
    expect(w.lock(i, 20 * 40)).toEqual([]);
    expect(w.settle(20 * 40 + PAUSE_MS - 40)).toEqual([]); // not long enough
    expect(w.settle(20 * 40 + PAUSE_MS).map(name)).toEqual(["1:2:1 haraka"]);
  });

  it("doesn't judge a word while it is still being said (a long madd), only once it's quiet", () => {
    const w = new HarakatWatch(words);
    const i = indexOf(1, 2, 1);
    w.add([...said.slice(0, 8)].map((tok, k) => ({ frame: 10 + 2 * k, tok, p: 0.9, vowels: { [tok]: 0.9 } })));
    w.lock(i, 20 * 40);
    w.add([{ frame: 45, tok: "ل", p: 0.9, vowels: {} }]);
    expect(w.settle(48 * 40)).toEqual([]);
  });

  it("judges nothing when the sounds don't line up up to the place", () => {
    const w = new HarakatWatch(words);
    w.add(tokens(10));
    // Locked far away from what was said: nothing matches there.
    expect(w.lock(indexOf(2, 255, 10), 60 * 40)).toEqual([]);
    expect(w.finish()).toEqual([]);
  });
});

describe("added madd", () => {
  // 1:7: صiرAطa|لaذIنa|ءaنعaمتa|عaلaيهiم|غaيرi …
  const run = (text: string, long: Record<number, number> = {}) => {
    const w = new HarakatWatch(words);
    const toks = [...text].map((tok, k) => ({ frame: 10 + 2 * k, tok, p: 0.9, vowels: { [tok]: 0.9, [tok.toLowerCase()]: long[k] ?? 0.05 } as Record<string, number> }));
    w.add(toks);
    const i = indexOf(1, 7, 1);
    w.lock(i, 0);
    return [...w.lock(i + 2, 40 * 40), ...w.finish()].map(name);
  };
  it("flags a short vowel at a word's end said long (صراطا)", () => {
    expect(run("صiرAطAلaذIنaءaنعaمتa")).toEqual(["1:7:1 added"]);
  });
  it("lets it go when the short vowel was close", () => {
    expect(run("صiرAطAلaذIنaءaنعaمتa", { 5: 0.55 })).toEqual([]);
  });
  it("flags a long vowel said after a word that ends on a consonant (عليهمو)", () => {
    const w = new HarakatWatch(words);
    const text = "ءaنعaمتaعaلaيهiمUغaيرiلمaغضUبi";
    w.add([...text].map((tok, k) => ({ frame: 10 + 2 * k, tok, p: 0.9, vowels: { [tok]: 0.9 } })));
    const i = indexOf(1, 7, 3);
    w.lock(i, 0);
    expect([...w.lock(i + 2, 40 * 40), ...w.lock(i + 3, 60 * 40), ...w.finish()].map(name)).toEqual(["1:7:4 added"]);
  });
  it("lets a word go that is said long at a stop (إلا، أنا، ولا): the reference has it joined", () => {
    expect(longAtStop(indexOf(1, 7, 8))).toBe(true); // وَلَا
    expect(longAtStop(indexOf(1, 7, 1))).toBe(false); // صِرَٰطَ
    const w = new HarakatWatch(words);
    const text = "عaلaيهiموaلAضAلIن"; // ولا said long, as at a stop
    w.add([...text].map((tok, k) => ({ frame: 10 + 2 * k, tok, p: 0.9, vowels: { [tok]: 0.9 } })));
    w.lock(indexOf(1, 7, 7), 0);
    expect([...w.lock(indexOf(1, 7, 9), 30 * 40), ...w.finish()]).toEqual([]);
  });
  it("doesn't take a long madd heard in two pieces for one added", () => {
    const w = new HarakatWatch(words);
    const text = "وaلaضAلIIن"; // الضالِيين: the I in two runs
    w.add([...text].map((tok, k) => ({ frame: 10 + 2 * k, tok, p: 0.9, vowels: { [tok]: 0.9 } })));
    w.lock(indexOf(1, 7, 8), 0);
    expect([...w.lock(indexOf(1, 7, 9), 14 * 40), ...w.finish()]).toEqual([]);
  });
  const said = (text: string, gapAt = -1, gap = 0) => [...text].map((tok, k) => ({ frame: 10 + 2 * k + (gapAt >= 0 && k >= gapAt ? gap : 0), tok, p: 0.9, vowels: { [tok]: 0.9 } as Record<string, number> }));
  it("at an ayah's end, going on: flags an ending said long (يوقنونا) or as another vowel (يوقنونُ)", () => {
    for (const [v, kind] of [["A", "added"], ["u", "haraka"]]) {
      const w = new HarakatWatch(words);
      w.add(said(`هuميUقiنUن${v}ءuلAءiكa`));
      w.lock(indexOf(2, 4, 11), 0);
      expect([...w.lock(indexOf(2, 5, 1), 30 * 40), ...w.finish()].map(name)).toEqual([`2:4:12 ${kind}`]);
    }
  });
  it("at an ayah's end, a stop then a vowel to start again isn't an ending", () => {
    const w = new HarakatWatch(words);
    // 1:3 …رaحIم, a stop, then "a" and مAلiكi (1:4).
    w.add(said("رaحIمaمAلiكiيaومi", 5, 20));
    w.lock(indexOf(1, 3, 2), 0);
    expect([...w.lock(indexOf(1, 4, 2), 50 * 40), ...w.finish()]).toEqual([]);
  });
  it("flags عليهمو after a doubled sound", () => {
    const w = new HarakatWatch(words);
    w.add(said("ءaنعaمتaعaلaيهiممUغaيرiلمaغضUبi"));
    w.lock(indexOf(1, 7, 3), 0);
    expect([...w.lock(indexOf(1, 7, 6), 60 * 40), ...w.finish()].map(name)).toEqual(["1:7:4 added"]);
  });
  it("says nothing on the words said right", () => {
    expect(run("صiرAطaلaذIنaءaنعaمتa")).toEqual([]);
  });
});

describe("judgeLast", () => {
  const tok = (t: string, p: number, vowels: Record<string, number>): EarlyToken => ({ frame: 0, tok: t, p, vowels });
  it("flags a case ending clearly said as another vowel, short or long", () => {
    expect(judgeLast("i", tok("u", 0.8, { u: 0.8, i: 0.05 }))).toBe(true); // فيهُ
    expect(judgeLast("a", tok("U", 0.9, { U: 0.9 }))).toBe(true); // أنزلُو
  });
  it("doesn't take the vowel a reciter starts again with, after a stop, for the ending (الرحمنِ | ءَرحيم)", () => {
    const w = new HarakatWatch(words);
    // 1:3 ءaرaحمAنi|رaحIم: الرحمن, a stop (its i not said), then "a" to start again on الرحيم.
    const said = [..."ءaرaحمAن"].map((tok, k) => ({ frame: 10 + 2 * k, tok, p: 0.9, vowels: { [tok]: 0.9 } as Record<string, number> }));
    said.push({ frame: 40, tok: "|", p: 0.9, vowels: {} }, ...[..."aرaحIم"].map((tok, k) => ({ frame: 50 + 2 * k, tok, p: 0.9, vowels: { [tok]: 0.9 } as Record<string, number> })));
    w.add(said);
    w.lock(indexOf(1, 3, 1), 0);
    expect([...w.lock(indexOf(1, 3, 2), 60 * 40), ...w.finish()]).toEqual([]);
  });
  it("lets the same vowel, a doubt, or the vowel said long go (that one is an added madd)", () => {
    expect(judgeLast("i", tok("i", 0.9, {}))).toBe(false);
    expect(judgeLast("a", tok("A", 0.9, {}))).toBe(false);
    expect(judgeLast("i", tok("u", 0.55, { u: 0.55, i: 0.26 }))).toBe(false);
    // The bar for the right ending: under .3 inside an ayah; under .25 at an ayah's end (heard less surely).
    expect(judgeLast("i", tok("u", 0.8, { u: 0.8, i: 0.29 }))).toBe(true);
    expect(judgeLast("i", tok("u", 0.8, { u: 0.8, i: 0.3 }))).toBe(false);
    expect(judgeLast("a", tok("u", 0.5, { u: 0.5, a: 0.24 }), AYAH_END_MIN, EXPECTED_MAX)).toBe(true);
    expect(judgeLast("a", tok("u", 0.5, { u: 0.5, a: 0.27 }), AYAH_END_MIN, EXPECTED_MAX)).toBe(false);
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
    const r = parseReference("1:1\tبiسمi|لAهi\n1:2\tءaلحaمدu|لiلAهi|رaبi+\n");
    expect(r.sounds(4)).toBe("رaبi");
    expect(r.longAtStop?.(4)).toBe(true);
    expect(r.longAtStop?.(3)).toBe(false);
    expect(r.count).toBe(5);
    expect(r.index(1, 2, 3)).toBe(4);
    expect(r.sounds(4)).toBe("رaبi");
    expect(r.place(2)).toEqual({ surah: 1, ayah: 2, word: 1 });
    expect(r.index(9, 9, 1)).toBe(-1);
  });
});
