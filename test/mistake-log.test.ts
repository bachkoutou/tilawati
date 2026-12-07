import { describe, expect, it } from "vitest";
import { MistakeLog } from "../src/mistake-log";

const at = (surah: number, ayah: number, word: number) => ({ surah, ayah, word });

describe("MistakeLog", () => {
  it("keeps a mistake once reported, with its latest place and class", () => {
    const log = new MistakeLog();
    expect(log.note("a", "omitted_word", at(2, 5, 3))).toBe(true);
    log.note("a", "substituted_word", at(2, 5, 4));
    expect(log.list()).toEqual([{ id: "a", errorClass: "substituted_word", location: at(2, 5, 4) }]);
  });

  it("keeps what was expected and what was heard, when the engine says", () => {
    const log = new MistakeLog();
    log.note("a", "hafs_reading", at(91, 15, 1), { expected: "فaلA", heard: "وaلA", rule: "farsh" });
    expect(log.list()).toEqual([{ id: "a", errorClass: "hafs_reading", location: at(91, 15, 1), expected: "فaلA", heard: "وaلA", rule: "farsh" }]);
  });

  it("keeps what was heard when a later report of the same mistake doesn't say", () => {
    const log = new MistakeLog();
    log.note("a", "wrong_word", at(91, 15, 1), { expected: "فaلA", heard: "وaلA" });
    log.note("a", "wrong_word", at(91, 15, 1));
    expect(log.list()[0]).toMatchObject({ expected: "فaلA", heard: "وaلA" });
  });

  it("drops a call the engine takes back as unsure", () => {
    const log = new MistakeLog();
    log.note("a", "omitted_word", at(2, 5, 3));
    expect(log.unsure("a")).toEqual({ id: "a", errorClass: "omitted_word", location: at(2, 5, 3) });
    expect(log.list()).toEqual([]);
    expect(log.unsure("b")).toBeNull();
  });

  it("forgets everything on clear, and ignores what comes later about those mistakes", () => {
    const log = new MistakeLog();
    log.note("a", "omitted_word", at(2, 5, 3));
    expect(log.clear().map((m) => m.id)).toEqual(["a"]);
    expect(log.list()).toEqual([]);
    expect(log.note("a", "omitted_word", at(2, 5, 3))).toBe(false);
    expect(log.note("b", "omitted_word", at(2, 6, 1))).toBe(true);
    expect(log.list().map((m) => m.id)).toEqual(["b"]);
  });

  it("lists in the order first reported", () => {
    const log = new MistakeLog();
    log.note("b", "x", at(3, 1, 1));
    log.note("a", "x", at(2, 1, 1));
    log.note("b", "y", at(3, 1, 2));
    expect(log.list().map((m) => m.id)).toEqual(["b", "a"]);
  });
});
