import { describe, expect, it } from "vitest";
import { ADOPT_AYAHS, ADOPT_WORDS, AHEAD_WORDS, BACK, LEAVE_MS, PlaceGuard } from "../src/place-guard";

// Ten ayahs a page: ayahs 0-9 on page 1, 10-19 on page 2, and so on.
const page = (i: number) => Math.floor(i / 10) + 1;

/** A guard on ayah 12 (page 2) that then left for ayah 400. */
function leftFor400() {
  const g = new PlaceGuard(page);
  g.check(12, 0);
  expect(g.check(400, 1000)).toBe("pending");
  expect(g.check(400, 1000 + LEAVE_MS)).toBe("left");
  return g;
}

describe("PlaceGuard", () => {
  it("follows the first lock, wherever it is", () => {
    expect(new PlaceGuard(page).check(5000, 0)).toBe("follow");
  });

  it("starts on the resumed place: a lock elsewhere is a jump, not the first lock", () => {
    const g = new PlaceGuard(page, 12);
    expect(g.anchor).toBe(12);
    expect(g.check(14, 0, 6, 9)).toBe("follow"); // Tilawa needs a few words to find the place
    expect(g.check(400, 100)).toBe("pending");
  });

  it("follows the reciter ayah by ayah, across a page turn", () => {
    const g = new PlaceGuard(page);
    for (const i of [7, 8, 9, 10, 11]) expect(g.check(i, i * 1000)).toBe("follow");
  });

  it("lets the reciter go back over a few ayahs, or anywhere on the same page", () => {
    const g = new PlaceGuard(page);
    g.check(28, 0);
    expect(g.check(28 - BACK, 10)).toBe("follow");
    expect(g.check(20, 20)).toBe("follow"); // the top of the page
  });

  it("follows a few words ahead, in the ayah or into the next one", () => {
    const g = new PlaceGuard(page);
    g.check(18, 0, 4, 10);
    expect(g.check(18, 100, 5 + AHEAD_WORDS, 10)).toBe("follow"); // passed over AHEAD_WORDS words
    for (let w = 6 + AHEAD_WORDS; w < 10; w++) expect(g.check(18, 100 + w, w, 10)).toBe("follow"); // on to the last word
    expect(g.check(19, 200, AHEAD_WORDS, 8)).toBe("follow"); // into the next ayah, AHEAD_WORDS passed over
    for (let w = AHEAD_WORDS + 1; w < 8; w++) expect(g.check(19, 300 + w, w, 8)).toBe("follow");
    expect(g.check(20, 400, AHEAD_WORDS, 8)).toBe("follow"); // across a page too
  });

  it("calls a lock further ahead a jump, even in the same ayah or the next one, or later on the page", () => {
    const at = (word: number) => { const g = new PlaceGuard(page); g.check(12, 0, word, 17); return g; };
    expect(at(4).check(12, 100, 5 + AHEAD_WORDS + 1, 17)).toBe("pending");
    // The reciter at word 8 of 17; Tilawa locks on word 10 of the next ayah (al-Baqara 13 → 14).
    const g = at(8);
    expect(g.check(13, 100, 10, 12)).toBe("pending");
    expect(g.check(13, 100 + LEAVE_MS, 10, 12)).toBe("left");
    expect(g.anchor).toBe(12);
    expect(at(16).check(15, 100, 0, 5)).toBe("pending"); // later on the same page
  });

  it("follows a lock that was wrong once the words go on one after another over there (an-Nur 61: 22, then 40…)", () => {
    const g = new PlaceGuard(page);
    g.check(12, 0, 22, 90);
    expect(ADOPT_WORDS).toBe(3);
    expect(g.check(12, 100, 40, 90)).toBe("pending");
    expect(g.check(12, 400, 41, 90)).toBe("pending");
    expect(g.check(12, 700, 42, 90)).toBe("follow");
    expect(g.check(12, 900, 43, 90)).toBe("follow");
  });

  it("does not count a lock that stays on one word, or hops about, as words going on", () => {
    const g = new PlaceGuard(page);
    g.check(12, 0, 2, 17);
    g.check(13, 100, 10, 12);
    g.check(13, 200, 10, 12);
    g.check(12, 300, 14, 17);
    expect(g.check(13, 300 + LEAVE_MS, 10, 12)).toBe("left");
  });

  it("follows on when Tilawa lost the place for a few words, even past LEAVE_MS, without a beep", () => {
    const g = new PlaceGuard(page);
    g.check(12, 0, 5, 40);
    expect(g.check(12, 1000, 11, 40)).toBe("pending");
    expect(g.check(12, 2000, 12, 40)).toBe("pending");
    expect(g.check(12, 3000, 13, 40)).toBe("follow");
  });

  it("measures forward from the furthest place reached: a stray lock back doesn't make the next word a jump", () => {
    const g = new PlaceGuard(page);
    g.check(12, 0, 9, 17);
    expect(g.check(11, 100, 3, 10)).toBe("follow");
    expect(g.check(12, 200, 10, 17)).toBe("follow");
  });

  it("follows the reciter back to repeat words, then on from there", () => {
    const g = new PlaceGuard(page);
    g.check(12, 0, 9, 17);
    expect(g.check(12, 100, 2, 17)).toBe("follow");
    for (let w = 3; w <= 11; w++) expect(g.check(12, 100 * w, w, 17)).toBe("follow");
    expect(g.check(12, 2000, 16, 17)).toBe("pending"); // past the furthest reached by more than AHEAD_WORDS
  });

  it("calls a jump to another page or surah a mistake, once it holds, and stays put", () => {
    const g = leftFor400();
    expect(g.isAway).toBe(true);
    expect(g.check(400, 5000)).toBe("away");
    expect(g.anchor).toBe(12);
  });

  it("ignores a moment on a look-alike ayah elsewhere", () => {
    const g = new PlaceGuard(page);
    g.check(12, 0);
    expect(g.check(400, 1000)).toBe("pending");
    expect(g.check(13, 1200)).toBe("follow");
    expect(g.check(400, 1000 + LEAVE_MS)).toBe("pending"); // a new excursion: the clock starts again
    expect(g.isAway).toBe(false);
  });

  it("follows again once the reciter comes back", () => {
    const g = leftFor400();
    expect(g.check(13, 6000)).toBe("back");
    expect(g.isAway).toBe(false);
    expect(g.check(14, 7000)).toBe("follow");
  });

  it(`moves to the new place after ${ADOPT_AYAHS} ayahs recited there`, () => {
    const g = leftFor400();
    expect(g.check(401, 6000)).toBe("away");
    expect(g.check(402, 7000)).toBe("moved");
    expect(g.anchor).toBe(402);
    expect(g.check(403, 8000)).toBe("follow");
  });

  it("keeps the checker's mistakes on the place and the next page, not away from it", () => {
    const g = new PlaceGuard(page);
    g.check(12, 0);
    expect(g.accepts(15)).toBe(true);
    expect(g.accepts(25)).toBe(true); // next page: the lock may not have caught up yet
    expect(g.accepts(400)).toBe(false);
    g.check(400, 100);
    g.check(400, 100 + LEAVE_MS);
    expect(g.accepts(13)).toBe(false); // away: nothing counts until the reciter is back
  });
});

describe("the basmala between surahs (the user's report, 2026-12-11)", () => {
  // Al-Fatiha's basmala is its first ayah (index 0): a basmala said before a surah can lock there.
  it("is not a jump: however long it lasts, nothing is said and the place stays", () => {
    const g = new PlaceGuard(page);
    g.check(200, 0, 5, 6);
    for (const t of [500, 1000, 1000 + LEAVE_MS, 4000]) expect(g.check(0, t, 2, 4)).toBe("pending");
    expect(g.anchor).toBe(200);
    expect(g.check(201, 5000, 0, 8)).toBe("follow"); // the next surah's opening
  });

  it("but going on into al-Fatiha after it is a jump as any other", () => {
    const g = new PlaceGuard(page);
    g.check(200, 0);
    g.check(0, 100);
    expect(g.check(1, 200)).toBe("pending");
    expect(g.check(1, 200 + LEAVE_MS)).toBe("left");
  });

  it("also where else the engine finds a basmala (an-Naml 27:30 ends with one), given to the guard", () => {
    const g = new PlaceGuard(page, null, [0, 3200]);
    g.check(200, 0);
    for (const t of [500, 1000 + LEAVE_MS, 4000]) expect(g.check(3200, t)).toBe("pending");
    expect(g.check(201, 5000)).toBe("follow");
  });

  it("is not taken as the first place either: a new session that opens with it waits for the surah", () => {
    const g = new PlaceGuard(page);
    expect(g.check(0, 0, 2, 4)).toBe("pending");
    expect(g.anchor).toBeNull();
    expect(g.check(200, 1000, 0, 8)).toBe("follow"); // al-Baqara 2:1, the reviewer's case
    expect(g.check(200, 2000, 1, 8)).toBe("follow");
  });

  it("in al-Fatiha itself, the place is taken from its second ayah on", () => {
    const g = new PlaceGuard(page);
    expect(g.check(0, 0)).toBe("pending");
    expect(g.check(1, 1000)).toBe("follow");
    expect(g.check(2, 2000)).toBe("follow");
  });
});
