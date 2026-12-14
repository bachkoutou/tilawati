import { describe, expect, it } from "vitest";
import { PALETTES, setPageStyle, wordInk, type Lights, type Word } from "../src/tilawa-demo/mushaf/page";

const lights = (over: Partial<Lights> = {}): Lights => ({ said: new Set(), marks: new Set(), pasts: new Set(), warns: new Set(), pastWarns: new Set(), lits: new Set(), current: null, from: null, since: 0, glows: new Map(), hover: null, hidden: false, revealed: new Set(), ...over });
const word: Word = { k: "37:3:1", a: "37:3", text: "ذكرا", x0: 0, x1: 10, y: 0, end: false };

describe("the reader's words (the user, 2026-12-14: the green of what was read stays)", () => {
  it("are green once recited, the ayahs of a take that ended included; the others in the page's ink", () => {
    setPageStyle({ bare: true, dark: true, h: 2000 });
    expect(wordInk(lights(), word)).toBe(PALETTES.dark.INK);
    expect(wordInk(lights({ lits: new Set(["37:3"]) }), word)).toBe(PALETTES.dark.COBALT);
    expect(wordInk(lights({ said: new Set(["37:3:1"]) }), word)).toBe(PALETTES.dark.COBALT);
    expect(wordInk(lights({ current: "37:3:1" }), word)).toBe(PALETTES.dark.COBALT);
  });
});
