import { describe, expect, it } from "vitest";
import { AHEAD, BACK, PlaceGuard } from "../src/place-guard";

// Ten ayahs a page: ayahs 0-9 on page 1, 10-19 on page 2, and so on.
const page = (i: number) => Math.floor(i / 10) + 1;

describe("PlaceGuard", () => {
  it("follows the first lock, wherever it is", () => {
    expect(new PlaceGuard(page).check(5000)).toBe("follow");
  });

  it("follows the reciter ayah by ayah, across a page turn", () => {
    const g = new PlaceGuard(page);
    for (const i of [7, 8, 9, 10, 11]) expect(g.check(i)).toBe("follow");
  });

  it("lets the reciter go back over a few ayahs, or anywhere on the same page", () => {
    const g = new PlaceGuard(page);
    g.check(28);
    expect(g.check(28 - BACK)).toBe("follow");
    expect(g.check(20)).toBe("follow"); // the top of the page
  });

  it("calls a jump to another page or surah a mistake, once, and stays put", () => {
    const g = new PlaceGuard(page);
    g.check(12);
    expect(g.check(400)).toBe("left");
    expect(g.isAway).toBe(true);
    expect(g.check(401)).toBe("away");
    expect(g.anchor).toBe(12);
  });

  it("follows again once the reciter comes back", () => {
    const g = new PlaceGuard(page);
    g.check(12);
    g.check(400);
    expect(g.check(13)).toBe("back");
    expect(g.isAway).toBe(false);
    expect(g.check(14)).toBe("follow");
  });

  it("allows a short skip ahead (the checker reports it), but not a long one", () => {
    const g = new PlaceGuard(page);
    g.check(18);
    expect(g.near(18 + AHEAD)).toBe(true);
    expect(g.near(18 + AHEAD + 10)).toBe(false);
  });
});
