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

  it("keeps a mistake the reciter corrected: it was still a mistake", () => {
    const log = new MistakeLog();
    log.note("a", "omitted_word", at(2, 5, 3));
    log.corrected("a");
    expect(log.list()).toHaveLength(1);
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
    expect(log.isCleared("a")).toBe(true);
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

  it("tells whether another kept mistake sits on a word", () => {
    const log = new MistakeLog();
    log.note("a", "x", at(2, 5, 3));
    log.note("b", "y", at(2, 5, 3));
    expect(log.onWord(at(2, 5, 3), "a")).toBe(true);
    log.unsure("b");
    expect(log.onWord(at(2, 5, 3), "a")).toBe(false);
  });
});
