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
    expect(g.check(11, 100, 3, 10)).toBe("follow"); // any word of the ayah just before (waqf and ibtida)
    expect(g.check(12, 200, 10, 17)).toBe("follow");
    expect(g.check(10, 300, 0, 10)).toBe("follow"); // an earlier ayah's opening, to repeat
    expect(g.check(12, 400, 11, 17)).toBe("follow");
  });

  it("follows the reciter back to repeat words, then on from there", () => {
    const g = new PlaceGuard(page);
    g.check(12, 0, 9, 17);
    expect(g.check(12, 100, 2, 17)).toBe("follow");
    for (let w = 3; w <= 11; w++) expect(g.check(12, 100 * w, w, 17)).toBe("follow");
    expect(g.check(12, 2000, 16, 17)).toBe("pending"); // past the furthest reached by more than AHEAD_WORDS
  });

  // Look-alikes on one page (the user's case, 2026-12-10): Al Imran 178 and 180 both open «ولا يحسبن الذين», here
  // ayahs 15 and 17. Tilawa follows the shared words in the ayah being read, and relocates at the first word that
  // differs: that word belongs to the other ayah, so the reciter slipped. The page stays, and it is a mistake.
  describe("look-alike openings on the same page", () => {
    /** The reciter past the shared opening of ayah 17 (word 2 of 12). */
    const in180 = () => { const g = new PlaceGuard(page); g.check(16, 0, 0, 9); g.check(16, 500, 8, 9); g.check(17, 900, 0, 12); g.check(17, 1100, 1, 12); g.check(17, 1300, 2, 12); return g; };

    it("does not go back to the earlier one: a word of it, read here, is a mistake", () => {
      const g = in180();
      expect(g.check(15, 1500, 3, 14)).toBe("pending"); // «كفروا»: 178's, not 180's «يبخلون»
      expect(g.check(15, 1500 + LEAVE_MS, 3, 14)).toBe("left");
      expect(g.anchor).toBe(17);
    });

    it("does not follow it either when the reciter goes on reading the other one", () => {
      const g = in180();
      for (let w = 3; w <= 3 + ADOPT_WORDS; w++) expect(g.check(15, 1500 + w * 100, w, 14)).toBe("pending");
      expect(g.check(15, 1800 + LEAVE_MS, 7, 14)).toBe("left"); // read on in order, still called LEAVE_MS after the first
      expect(g.check(15, 1800 + LEAVE_MS + 300, 8, 14)).toBe("away");
      expect(g.check(17, 9000, 3, 12)).toBe("back"); // the right word of 180: on again
    });

    it("does not jump ahead to the later one", () => {
      const g = new PlaceGuard(page);
      g.check(15, 0, 0, 14); g.check(15, 200, 1, 14); g.check(15, 400, 2, 14);
      for (let w = 3; w <= 3 + ADOPT_WORDS; w++) expect(g.check(17, 600 + w * 200, w, 12)).toBe("pending");
      expect(g.anchor).toBe(15);
    });

    it("follows a restart a few words back in the ayah just before (waqf and ibtida)", () => {
      const g = in180();
      expect(g.check(16, 1500, 6, 9)).toBe("follow");
    });

    it("follows a repeat of an earlier ayah on, even past a word Tilawa skipped", () => {
      const g = in180();
      g.check(15, 1500, 0, 14); g.check(15, 1700, 1, 14);
      expect(g.check(15, 1900, 3, 14)).toBe("follow");
    });

    it("still follows Tilawa finding the reciter again mid-ayah on another page, after a few words", () => {
      const g = in180();
      expect(g.check(45, 1500, 3, 14)).toBe("pending");
      expect(g.check(45, 1700, 4, 14)).toBe("pending");
      expect(g.check(45, 1900, 5, 14)).toBe("follow");
    });

    it("does not move ahead to the later one's shared opening when starting the earlier one", () => {
      const g = new PlaceGuard(page);
      g.check(14, 0, 0, 6); g.check(14, 300, 5, 6);
      for (let w = 0; w < ADOPT_WORDS; w++) expect(g.check(17, 600 + w * 200, w, 12)).toBe("pending");
      expect(g.anchor).toBe(14);
      expect(g.check(15, 1400, 3, 14)).toBe("follow"); // «كفروا»: Tilawa back on the ayah being read
    });

    it("drops the checker's mistakes in the look-alike while Tilawa is over there", () => {
      const g = in180();
      g.check(15, 1500, 3, 14);
      expect(g.accepts(15)).toBe(false);
      expect(g.accepts(17)).toBe(true);
    });

    it("keeps a repeat going after a stray lock elsewhere", () => {
      const g = in180();
      g.check(15, 1500, 0, 14); g.check(15, 1700, 1, 14);
      expect(g.check(17, 1800, 1, 12)).toBe("follow"); // a stray lock on the place reached
      expect(g.check(15, 1900, 3, 14)).toBe("follow");
    });

    it("still follows a real repeat: back to an earlier ayah's opening", () => {
      const g = in180();
      expect(g.check(15, 1500, 0, 14)).toBe("follow");
      expect(g.check(15, 1700, 1, 14)).toBe("follow");
    });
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
