import { describe, expect, it } from "vitest";
import { hidden } from "../src/hifz";

const lights = (over: Partial<Parameters<typeof hidden>[0]> = {}) => ({
  hidden: true, said: new Set<string>(), current: null as string | null, marks: new Set<string>(), warns: new Set<string>(), ...over,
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
    expect(hidden(lights({ said: new Set(["2:5:3"]) }), word("2:5:3"))).toBe(false);
    expect(hidden(lights({ current: "2:5:3" }), word("2:5:3"))).toBe(false);
    expect(hidden(lights({ marks: new Set(["2:5:3"]) }), word("2:5:3"))).toBe(false);
    expect(hidden(lights({ warns: new Set(["2:5:3"]) }), word("2:5:3"))).toBe(false);
  });
});
