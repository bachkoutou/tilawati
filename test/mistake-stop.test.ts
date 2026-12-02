import { describe, expect, it } from "vitest";
import { MistakeStop } from "../src/mistake-stop";

// Places are [ayah index, word].
describe("MistakeStop", () => {
  it("follows freely while there is no mistake", () => {
    const s = new MistakeStop();
    expect(s.position([10, 1])).toBe("follow");
    expect(s.position([11, 4])).toBe("follow");
  });

  it("holds on the mistake's word: going further is not followed", () => {
    const s = new MistakeStop();
    s.mistake("m1", [10, 3]);
    expect(s.at).toEqual([10, 3]);
    expect(s.position([10, 3])).toBe("follow"); // still on the word itself
    expect(s.position([10, 4])).toBe("held");
    expect(s.position([11, 1])).toBe("held");
  });

  it("lets go once the reciter goes back to the word (or before it) after going past", () => {
    const s = new MistakeStop();
    s.mistake("m1", [10, 3]);
    s.position([10, 5]);
    expect(s.position([10, 1])).toBe("released");
    expect(s.at).toBeNull();
    expect(s.position([10, 6])).toBe("follow");
  });

  it("never holds again on a mistake already gone back over, when the checker confirms it later", () => {
    const s = new MistakeStop();
    s.mistake("m1", [10, 3]);
    s.position([10, 5]);
    s.position([10, 2]);
    s.mistake("m1", [10, 3]); // the late "confirmed"
    expect(s.at).toBeNull();
    expect(s.position([10, 4])).toBe("follow");
  });

  it("holds on the earliest open mistake, and on the next one when that is taken back", () => {
    const s = new MistakeStop();
    s.mistake("m1", [10, 3]);
    s.mistake("m0", [10, 1]);
    expect(s.at).toEqual([10, 1]);
    s.takenBack("m0");
    expect(s.at).toEqual([10, 3]);
    s.takenBack("m1");
    expect(s.at).toBeNull();
  });

  it("follows a mistake the checker moves to another word", () => {
    const s = new MistakeStop();
    s.mistake("m1", [10, 3]);
    s.mistake("m1", [10, 4]);
    expect(s.at).toEqual([10, 4]);
    expect(s.position([10, 4])).toBe("follow");
  });

  it("tells what lies past the held word", () => {
    const s = new MistakeStop();
    s.mistake("m1", [10, 3]);
    expect(s.beyond([10, 6])).toBe(true);
    expect(s.beyond([10, 3])).toBe(false);
  });

  it("drops everything when the take moves to another place", () => {
    const s = new MistakeStop();
    s.mistake("m1", [10, 3]);
    s.clear();
    expect(s.at).toBeNull();
    s.mistake("m1", [10, 3]);
    expect(s.at).toBeNull();
  });
});
