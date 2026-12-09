import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TOKENS } from "../src/harakat";
import { EXPLAIN } from "../src/tilawa-demo/lib/explain";
import { hamzaOnly, isHamzaRule, riwayahCheckWanted, RiwayahWatch, windowScore, type Form, type Found } from "../src/riwayah-check";

// What the fine-tuned Warsh model heard (its top 5 per 40 ms frame, as the engine's evidence carries them): Husary
// reading Hafs (مَالِكِ, وَلَا) and two Warsh reciters reading the same ayahs (مَلِكِ, فَلَا).
const fx = JSON.parse(readFileSync("test/fixtures/riwayah-check.json", "utf8")) as Record<string, { ids: number[]; probs: number[]; inter1: number[] }>;
// The model's early layer (inter1): every sound's log-probability per frame, as the engine's evidence carries it.
const early = (key: string) => ({ startFrame: 0, nFrames: fx[key].inter1.length / 38, vocab: 38, inter1: fx[key].inter1 });
const posteriors = (key: string) => ({ k: 5, startFrame: 0, nFrames: fx[key].ids.length / 5, ids: fx[key].ids, probs: fx[key].probs });

// Riwayat's hafs-forms.json for these words: the stretch read the Warsh way, and the Hafs way.
const FORMS: Record<string, [string, string]> = {
  "1:4:1": ["مaلiكiيaومi", "مAلiكiيaومi"],
  "91:15:1": ["فaلAيaخAفu", "وaلAيaخAفu"],
  "2:3:2": ["وaلaذIنaيUمiنUنaبiمA", "وaلaذIنaيuءمiنUنaبiمA"],
};

/** A take of one ayah: the evidence, then a lock on each word spread over it, then the end. */
function take(key: string, surah: number, ayah: number, words: number): Found[] {
  const watch = new RiwayahWatch(FORMS, 4, 40, "final");
  const p = posteriors(key);
  watch.add(p);
  const out: Found[] = [];
  const ms = p.nFrames * 40;
  for (let w = 1; w <= words; w++) out.push(...watch.lock({ surah, ayah, word: w }, (ms * w) / (words + 1)));
  out.push(...watch.finish(ms));
  return out;
}

describe("the Hafs reading of a Warsh word", () => {
  it("is found when it was read the Hafs way", () => {
    expect(take("hafs 91:15", 91, 15, 3).map((f) => f.location)).toEqual([{ surah: 91, ayah: 15, word: 1 }]);
    expect(take("hafs 1:4", 1, 4, 3).map((f) => f.location)).toEqual([{ surah: 1, ayah: 4, word: 1 }]);
  });

  it("says the word as heard and as written, when the list has them", () => {
    const watch = new RiwayahWatch({ "91:15:1": [...FORMS["91:15:1"], "فaلA", "وaلA"] }, 4, 40, "final");
    watch.add(posteriors("hafs 91:15"));
    const found = [1, 2, 3].flatMap((w) => watch.lock({ surah: 91, ayah: 15, word: w }, w * 1500));
    expect(found.map((f) => [f.expected, f.heard])).toEqual([["فaلA", "وaلA"]]);
  });

  it("is not found when it was read the Warsh way", () => {
    expect(take("warsh 91:15", 91, 15, 3)).toEqual([]);
    expect(take("warsh 1:4", 1, 4, 3)).toEqual([]);
  });

  it("is judged when the engine first locks a few words into the ayah (107:1 أَرَٰٓيْتَ, the user's take, 2026-12-08)", () => {
    const watch = new RiwayahWatch(FORMS, 4, 40, "final");
    const p = posteriors("hafs 91:15");
    watch.add(p);
    const ms = p.nFrames * 40;
    const found = [...watch.lock({ surah: 91, ayah: 15, word: 3 }, ms * 0.8), ...watch.finish(ms)];
    expect(found.map((f) => f.location)).toEqual([{ surah: 91, ayah: 15, word: 1 }]);
  });

  it("hears a word skipped mid-ayah from the last word locked, not from the ayah's start (the code review, 2026-12-08)", () => {
    const forms = { "2:3:4": FORMS["2:3:2"], "2:3:5": FORMS["2:3:2"] } as Record<string, Form>;
    const watch = new RiwayahWatch(forms, 4, 40, "final");
    // The windows as they are set (a skipped word is judged at once, so the pending list is empty after the lock).
    const starts: [string, number][] = [];
    const pending = (watch as unknown as { pending: Map<string, { start: number }> }).pending;
    const set = pending.set.bind(pending);
    pending.set = (k, p) => (starts.push([k, p.start]), set(k, p));
    for (const [w, ms] of [[1, 400], [2, 800], [3, 1200]]) watch.lock({ surah: 2, ayah: 3, word: w }, ms);
    watch.lock({ surah: 2, ayah: 3, word: 7 }, 2800);
    // 4: the word after the lock on 3, set then as always; 5: skipped, heard from the lock on 3 (not the ayah's start).
    expect(starts).toEqual([["2:3:4", 0], ["2:3:5", 1200 / 40]]);
  });

  it("looks back for a skipped word no further than the reciter's last place, in a later ayah too", () => {
    const watch = new RiwayahWatch({ ...FORMS, "91:16:1": FORMS["91:15:1"] }, 4, 40, "final");
    const p = posteriors("warsh 91:15");
    watch.add(p);
    const ms = p.nFrames * 40;
    // 91:15 read the Warsh way, then the engine is in 91:16 at once: the frames heard so far are 91:15's.
    expect([...watch.lock({ surah: 91, ayah: 15, word: 3 }, ms * 0.95), ...watch.lock({ surah: 91, ayah: 16, word: 3 }, ms), ...watch.finish(ms)]).toEqual([]);
  });

  it("is judged once the reciter is two words on, not before", () => {
    const watch = new RiwayahWatch(FORMS, 4, 40, "final");
    const p = posteriors("hafs 91:15");
    watch.add(p);
    expect(watch.lock({ surah: 91, ayah: 15, word: 1 }, 1000)).toEqual([]);
    expect(watch.lock({ surah: 91, ayah: 15, word: 2 }, 2500)).toEqual([]);
    expect(watch.lock({ surah: 91, ayah: 15, word: 3 }, 4500).map((f) => f.location.word)).toEqual([1]);
  });

  it("is judged on a pause", () => {
    const watch = new RiwayahWatch(FORMS, 4, 40, "final");
    watch.add(posteriors("hafs 1:4"));
    expect(watch.lock({ surah: 1, ayah: 4, word: 2 }, 2000)).toEqual([]);
    expect(watch.settle(2500)).toEqual([]);
    expect(watch.settle(3600).map((f) => f.location.word)).toEqual([1]);
  });

  it("is said once per take", () => {
    const watch = new RiwayahWatch(FORMS, 4, 40, "final");
    watch.add(posteriors("hafs 91:15"));
    const pass = () => [...[1, 2, 3].flatMap((w) => watch.lock({ surah: 91, ayah: 15, word: w }, w * 1500)), ...watch.finish(6200)];
    expect(pass().length).toBe(1);
    expect(pass().length).toBe(0);
  });
});

describe("the early layer (the last one has learnt Warsh's «يُومِنُونَ» and no longer hears the hamza)", () => {
  /** A take heard through one layer. */
  function heard(key: string, surah: number, ayah: number, words: number, layer: "early" | "final"): Found[] {
    const watch = new RiwayahWatch(FORMS, 4, 40, layer);
    if (layer === "early") watch.addEarly(early(key));
    else watch.add(posteriors(key));
    const n = fx[key].inter1.length / 38, ms = n * 40, out: Found[] = [];
    for (let w = 1; w <= words; w++) out.push(...watch.lock({ surah, ayah, word: w }, (ms * w) / (words + 1)));
    return [...out, ...watch.finish(ms)];
  }

  it("hears the hamza of يُؤْمِنُونَ said the Hafs way (2:3), where the last layer doesn't", () => {
    expect(heard("hafs 2:3", 2, 3, 7, "early").map((f) => f.location.word)).toEqual([2]);
    expect(heard("hafs 2:3", 2, 3, 7, "final")).toEqual([]);
  });

  it("and lets the Warsh reading by", () => {
    expect(heard("warsh 2:3", 2, 3, 7, "early")).toEqual([]);
  });

  it("still finds وَلَا and مَالِكِ, and lets فَلَا and مَلِكِ by", () => {
    expect(heard("hafs 91:15", 91, 15, 3, "early").map((f) => f.location.word)).toEqual([1]);
    expect(heard("hafs 1:4", 1, 4, 3, "early").map((f) => f.location.word)).toEqual([1]);
    expect(heard("warsh 91:15", 91, 15, 3, "early")).toEqual([]);
    expect(heard("warsh 1:4", 1, 4, 3, "early")).toEqual([]);
  });
});

describe("each word's rule (hafs-forms.json)", () => {
  it("comes with what was found, and a hamza rule is judged as a hamza (early layer, its margin)", () => {
    // Tagged النقل though its sounds alone wouldn't say hamza: the rule decides.
    const forms = { "2:3:2": [...FORMS["2:3:2"], "يUمiنUنa", "يuءمiنUنa", "ibdal"] as Form };
    const watch = new RiwayahWatch(forms, 100, 40, "auto", 2.5);
    watch.add(posteriors("hafs 2:3"));
    watch.addEarly(early("hafs 2:3"));
    const ms = (fx["hafs 2:3"].inter1.length / 38) * 40;
    const found = [...[1, 2, 3, 4, 5, 6, 7].flatMap((w) => watch.lock({ surah: 2, ayah: 3, word: w }, (ms * w) / 8)), ...watch.finish(ms)];
    expect(found.map((f) => [f.location.word, f.rule])).toEqual([[2, "ibdal"]]);
  });

  it("leaves out the rules it is told to (the ya of possession, until the reciters confirm it)", () => {
    const forms = { "91:15:1": [...FORMS["91:15:1"], "فaلA", "وaلA", "ya-idafa"] as Form };
    const take = (skip: Set<string>) => {
      const watch = new RiwayahWatch(forms, 4, 40, "final", 2.5, skip);
      watch.add(posteriors("hafs 91:15"));
      return [1, 2, 3].flatMap((w) => watch.lock({ surah: 91, ayah: 15, word: w }, w * 1500));
    };
    expect(take(new Set(["ya-idafa"]))).toEqual([]);
    expect(take(new Set()).length).toBe(1);
  });

  it("names the hamza rules", () => {
    expect(["naql", "ibdal", "hamza"].every(isHamzaRule)).toBe(true);
    expect(["farsh", "silat-mim", "ya-idafa", undefined].some(isHamzaRule)).toBe(false);
  });
});

describe("the diagnostic report", () => {
  it("hears of every listed word judged, with its margin, also those that pass; and of one with no audio", () => {
    const forms = { "91:15:1": [...FORMS["91:15:1"], "فaلA", "وaلA", "farsh"] as Form };
    const seen: string[] = [];
    const watch = new RiwayahWatch(forms, 100, 40, "final", 2.5);
    watch.onJudge = (k, margin) => seen.push(`${k} ${margin === null ? "none" : "scored"}`);
    watch.add(posteriors("hafs 91:15"));
    expect([1, 2, 3].flatMap((w) => watch.lock({ surah: 91, ayah: 15, word: w }, w * 1500))).toEqual([]); // under 100
    expect(seen).toEqual(["91:15:1 scored"]);
  });
});

describe("a pause", () => {
  it("doesn't judge the listed word after it, not yet said: it is judged once said", () => {
    const forms = { "2:3:2": [...FORMS["2:3:2"], "يUمiنUنa", "يuءمiنUنa", "ibdal"] as Form };
    const watch = new RiwayahWatch(forms, 4, 40, "auto", 2.5);
    watch.add(posteriors("hafs 2:3"));
    watch.addEarly(early("hafs 2:3"));
    const ms = (fx["hafs 2:3"].inter1.length / 38) * 40;
    expect(watch.lock({ surah: 2, ayah: 3, word: 1 }, ms / 8)).toEqual([]);
    expect(watch.settle(ms / 8 + 2000)).toEqual([]); // a pause on الذين: يؤمنون not said yet
    const later = [2, 3, 4, 5, 6, 7].flatMap((w) => watch.lock({ surah: 2, ayah: 3, word: w }, (ms * w) / 8));
    expect([...later, ...watch.finish(ms)].map((f) => f.location.word)).toEqual([2]);
  });

  it("falls back to the last layer when the model has no early one (the light model)", () => {
    const forms = { "91:15:1": [...FORMS["91:15:1"], "فaلA", "وaلA", "naql"] as Form };
    const watch = new RiwayahWatch(forms, 4, 40, "auto", 2.5);
    watch.add(posteriors("hafs 91:15")); // no addEarly
    const found = [1, 2, 3].flatMap((w) => watch.lock({ surah: 91, ayah: 15, word: w }, w * 1500));
    expect(found.map((f) => f.location.word)).toEqual([1]);
  });
});

describe("auto: the early layer for a hamza, the last one for the rest", () => {
  it("tells a hamza difference from the others", () => {
    expect(hamzaOnly("يUمiنUنa", "يuءمiنUنa")).toBe(true);
    expect(hamzaOnly("فaلA", "وaلA")).toBe(false);
    expect(hamzaOnly("مaلiكi", "مAلiكi")).toBe(false);
  });

  it("asks less of a hamza: a small margin is enough", () => {
    const forms = { "2:3:2": [...FORMS["2:3:2"], "يUمiنUنa", "يuءمiنUنa"] as [string, string, string, string] };
    const watch = new RiwayahWatch(forms, 100, 40, "auto", 2.5);
    watch.add(posteriors("hafs 2:3"));
    watch.addEarly(early("hafs 2:3"));
    const ms = (fx["hafs 2:3"].inter1.length / 38) * 40;
    const found = [...[1, 2, 3, 4, 5, 6, 7].flatMap((w) => watch.lock({ surah: 2, ayah: 3, word: w }, (ms * w) / 8)), ...watch.finish(ms)];
    expect(found.map((f) => f.location.word)).toEqual([2]); // the other words' margin (100) would never be reached
  });

  it("catches يُؤْمِنُونَ (2:3) with both layers fed, and lets the Warsh reading by", () => {
    const forms = { "2:3:2": [...FORMS["2:3:2"], "يUمiنUنa", "يuءمiنUنa"] as [string, string, string, string] };
    const run = (key: string) => {
      const watch = new RiwayahWatch(forms, 4, 40, "auto");
      watch.add(posteriors(key));
      watch.addEarly(early(key));
      const ms = (fx[key].inter1.length / 38) * 40;
      return [...[1, 2, 3, 4, 5, 6, 7].flatMap((w) => watch.lock({ surah: 2, ayah: 3, word: w }, (ms * w) / 8)), ...watch.finish(ms)];
    };
    expect(run("hafs 2:3").map((f) => f.location.word)).toEqual([2]);
    expect(run("warsh 2:3")).toEqual([]);
  });
});

describe("windowScore", () => {
  it("prefers the sounds that were said, anywhere in the stretch", () => {
    // Three frames: blank, ف, blank (a filler can take the rest).
    const F = (best: number) => { const r = new Float64Array(38).fill(Math.log(1e-4)); r[best] = 0; return r; };
    const id = (c: string) => TOKENS.indexOf(c) + 1;
    const frames = [F(0), F(id("ف")), F(0), F(0)];
    expect(windowScore(frames, [id("ف")])).toBeGreaterThan(windowScore(frames, [id("و")]));
  });
});

describe("the list shipped with the Warsh mushaf (warsh/data/hafs-forms.json, from riwayat)", () => {
  const shipped = JSON.parse(readFileSync("warsh/data/hafs-forms.json", "utf8")) as { version: string; words: Record<string, [string, string]> };
  it("has the words tried here, the same both ways", () => {
    expect(shipped.version).toBe("hafs-forms-v2");
    for (const [k, v] of Object.entries(FORMS)) expect(shipped.words[k].slice(0, 2)).toEqual(v);
  });
  it("puts back only the word's own hamza: «لَلَاخِرَةَ وَالُاولَىٰ» read with only والأولى the Hafs way is caught (2026-12-08)", () => {
    expect(shipped.words["92:13:4"].slice(0, 2)).toEqual(["لaلAخiرaتaوaلUلA", "لaلAخiرaتaوaلءUلA"]);
  });
  it("undoes a naql between two words whole, and only it: «قُلْ أَرَءَيْتُمْ», «كُفُوًا أَحَدٌۢ» (the reviews, 2026-12-08)", () => {
    expect(shipped.words["10:50:1"].slice(0, 2)).toEqual(["قuلaرAيتuمU", "قuلءaرAيتuمU"]);
    expect(shipped.words["112:4:5"].slice(0, 2)).toEqual(["كuفuءaنaحaد", "كuفuءaنءaحaد"]);
    expect(shipped.words["6:15:13"][1]).toBe("يuطعaمuقuلءiنiيa"); // إِنِّيَ keeps its nun and its ya
    expect(shipped.words["2:32:12"][1]).toBe("لaكuمUءiنIءaعلaمu"); // لَكُمُۥٓ keeps its silat al-mim
  });
});

// The user's take, 2026-12-08: on the Hafs mushaf, مِنَ ٱلْأَمْرِ read the Warsh way (مِنَ لَمْرِ) passed.
describe("the mirror list shipped with the Hafs mushaf (public/warsh-forms.json, from riwayat --side=hafs)", () => {
  const shipped = JSON.parse(readFileSync("public/warsh-forms.json", "utf8")) as { version: string; words: Record<string, [string, string, string, string, string]> };
  it("is keyed by Hafs's numbering, the Hafs stretch (right there) first and the Warsh one second", () => {
    expect(shipped.words["45:18:6"]).toEqual(["مiنaلءaمرiفaتaبiعهA", "مiنaلaمرiفaتaبiعهA", "لءaمرi", "لaمرi", "naql"]);
  });
  it("numbers words as the engine counts them: 15:7 تَأْتِينَا is its third word (لَّوْ مَا are two), and every key is a word", () => {
    expect(shipped.words["15:7:3"].slice(2, 4)).toEqual(["تaءتIنA", "تAتIنA"]);
    expect(shipped.words["15:7:2"]).toBeUndefined();
    const ref = JSON.parse(readFileSync("node_modules/@tilawa/core/assets/ref-v3.json", "utf8")) as { ayahs: { s: number; a: number; w: string[] }[] };
    const count = new Map(ref.ayahs.map((x) => [`${x.s}:${x.a}`, x.w.length]));
    const out = Object.keys(shipped.words).filter((k) => {
      const [s, a, w] = k.split(":").map(Number);
      return !(w >= 1 && w <= (count.get(`${s}:${a}`) ?? 0));
    });
    expect(out).toEqual([]);
  });
  it("runs on the Hafs mushaf, public too, and on Warsh; not on Qalun", () => {
    const on = () => 1;
    expect(riwayahCheckWanted("hafs", on)).toBe(true);
    expect(riwayahCheckWanted("warsh", on)).toBe(true);
    expect(riwayahCheckWanted("qalun", on)).toBe(false);
    expect(riwayahCheckWanted("hafs", (k) => (k === "riwayah.warsh" ? 0 : 1))).toBe(false);
  });
  it("names its mistake «قراءة ورش»", () => {
    expect(EXPLAIN.warsh_reading.label).toBe("قراءة ورش");
  });
});
