import { describe, expect, it } from "vitest";
import { hidden, passed } from "../src/hifz";

const lights = (over: Partial<Parameters<typeof hidden>[0]> = {}) => ({
  hidden: true, revealed: new Set<string>(), current: null as string | null, marks: new Set<string>(), warns: new Set<string>(), ...over,
});
const word = (k: string, end = false) => ({ k, end });

describe("hidden (hifz mode)", () => {
  it("hides a word not recited yet, and only in hifz mode", () => {
    expect(hidden(lights(), word("2:5:3"))).toBe(true);
    expect(hidden(lights({ hidden: false }), word("2:5:3"))).toBe(false);
  });

  it("always shows the ayah number", () => {
    expect(hidden(lights(), word("2:5:9", true))).toBe(false);
  });

  it("shows a word once recited, the word being recited, and a word flagged in this take", () => {
    expect(hidden(lights({ revealed: new Set(["2:5:3"]) }), word("2:5:3"))).toBe(false);
    expect(hidden(lights({ current: "2:5:3" }), word("2:5:3"))).toBe(false);
    expect(hidden(lights({ marks: new Set(["2:5:3"]) }), word("2:5:3"))).toBe(false);
    expect(hidden(lights({ warns: new Set(["2:5:3"]) }), word("2:5:3"))).toBe(false);
  });
});

describe("passed", () => {
  const words = () => 10;
  const ws = (xs: { i: number; w: number }[]) => xs.map((x) => `${x.i}:${x.w}`);

  it("counts the word reached, and the words between on a short step", () => {
    expect(ws(passed({ i: 5, w: 2 }, { i: 5, w: 3 }, words))).toEqual(["5:3"]);
    expect(ws(passed({ i: 5, w: 2 }, { i: 5, w: 5 }, words))).toEqual(["5:3", "5:4", "5:5"]);
  });

  it("doesn't give away words jumped over, or going back", () => {
    expect(ws(passed({ i: 5, w: 1 }, { i: 5, w: 8 }, words))).toEqual(["5:8"]);
    expect(ws(passed({ i: 5, w: 8 }, { i: 5, w: 2 }, words))).toEqual(["5:2"]);
    expect(ws(passed(null, { i: 5, w: 4 }, words))).toEqual(["5:4"]);
    expect(ws(passed({ i: 5, w: 4 }, { i: 9, w: 0 }, words))).toEqual(["9:0"]);
  });

  it("fills in across the end of an ayah on a short step", () => {
    expect(ws(passed({ i: 5, w: 8 }, { i: 6, w: 1 }, words))).toEqual(["5:9", "6:0", "6:1"]);
    expect(ws(passed({ i: 5, w: 3 }, { i: 6, w: 0 }, words))).toEqual(["6:0"]);
  });
});
