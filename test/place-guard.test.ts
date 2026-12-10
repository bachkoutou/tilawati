import { describe, expect, it } from "vitest";
import { ADOPT_AYAHS, ADOPT_WORDS, AHEAD_WORDS, BACK, LEAVE_MS, lookAlike, PlaceGuard } from "../src/place-guard";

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

  // Look-alikes (the user's case, 2026-12-10): Al Imran 178 and 180 both open «وَلَا يَحْسَبَنَّ الَّذِينَ», here ayahs 15
  // and 17 of page 2. Tilawa follows the shared words in the ayah being read, and relocates at the first word that
  // differs: a slip into the look-alike, never a move, wherever it is.
  describe("look-alikes", () => {
    const text: Record<number, string> = {
      15: "وَلَا يَحْسَبَنَّ الَّذِينَ كَفَرُوا أَنَّمَا نُمْلِي لَهُمْ خَيْرٌ لِأَنْفُسِهِمْ",
      16: "مَا كَانَ اللَّهُ لِيَذَرَ الْمُؤْمِنِينَ عَلَى مَا أَنْتُمْ عَلَيْهِ",
      17: "وَلَا يَحْسَبَنَّ الَّذِينَ يَبْخَلُونَ بِمَا آتَاهُمُ اللَّهُ مِنْ فَضْلِهِ",
      26: "فَمَنْ يَعْمَلْ مِثْقَالَ ذَرَّةٍ خَيْرًا يَرَهُ وَاللَّهُ بِمَا تَعْمَلُونَ خَبِيرٌ",
      27: "قُلْ هُوَ اللَّهُ أَحَدٌ",
      18: "لَقَدْ سَمِعَ اللَّهُ قَوْلَ الَّذِينَ قَالُوا وَاللَّهُ بِمَا تَعْمَلُونَ خَبِيرٌ",
    };
    const words = (i: number) => text[i]?.split(" ") ?? [`w${i}a`, `w${i}b`, `w${i}c`];
    /** The reciter in 17 past its shared opening (word 2). */
    const in180 = () => { const g = new PlaceGuard(page, null, words); g.check(16, 0, 7, 8); g.check(17, 300, 0, 9); g.check(17, 500, 1, 9); g.check(17, 700, 2, 9); return g; };

    it("tells look-alike openings and endings apart, ignoring the harakat", () => {
      expect(lookAlike(words(15), words(17))).toEqual({ opening: true, ending: false });
      expect(lookAlike(words(26), words(18))).toEqual({ opening: false, ending: true });
      expect(lookAlike(words(15), words(16))).toEqual({ opening: false, ending: false });
      expect(lookAlike("ولا يحسبن".split(" "), words(17)).opening).toBe(true);
    });

    it("does not go back to the earlier one: its word, read here, is a mistake", () => {
      const g = in180();
      expect(g.check(15, 900, 3, 9)).toBe("pending");
      expect(g.check(15, 900 + LEAVE_MS, 3, 9)).toBe("left");
      expect(g.anchor).toBe(17);
    });

    it("does not follow it either when the reciter reads on in it", () => {
      const g = in180();
      for (let w = 3; w < 3 + ADOPT_WORDS; w++) expect(g.check(15, 900 + w * 100, w, 9)).toBe("pending");
      expect(g.check(15, 1200 + LEAVE_MS, 3 + ADOPT_WORDS, 9)).toBe("left");
      expect(g.check(17, 4000, 3, 9)).toBe("back"); // the right word of 180: on again
    });

    it("does not jump ahead to the later one", () => {
      const g = new PlaceGuard(page, null, words);
      g.check(14, 0, 0, 5); g.check(15, 300, 0, 9); g.check(15, 500, 1, 9); g.check(15, 700, 2, 9);
      for (let w = 3; w < 3 + ADOPT_WORDS; w++) expect(g.check(17, 900 + w * 100, w, 9)).toBe("pending");
      expect(g.anchor).toBe(15);
    });

    it("hands the shared words back when Tilawa followed them in the look-alike", () => {
      const g = new PlaceGuard(page, null, words);
      g.check(14, 0, 0, 3); g.check(14, 100, 1, 3); g.check(14, 200, 2, 3);
      for (let w = 0; w < 3; w++) expect(g.check(17, 400 + w * 200, w, 9)).toBe("pending");
      expect(g.check(15, 1000 + LEAVE_MS, 3, 9)).toBe("follow"); // «كفروا»: Tilawa back on the ayah being read
    });

    it("does not follow the ayah after a look-alike ending", () => {
      const g = new PlaceGuard(page, null, words);
      g.check(18, 500, 8, 9); // the end of 18: «…بما تعملون خبير»
      for (let w = 0; w < ADOPT_WORDS; w++) expect(g.check(27, 700 + w * 100, w, 4)).toBe("pending"); // after 26, alike
      expect(g.anchor).toBe(18);
      const mid = new PlaceGuard(page, null, words);
      mid.check(18, 0, 3, 9); // in the middle of 18: its ending isn't reached, so 27 is only far
      for (let w = 0; w < ADOPT_WORDS - 1; w++) mid.check(27, 100 + w * 100, w, 4);
      expect(mid.check(27, 400, ADOPT_WORDS - 1, 4)).toBe("follow"); // words going on there: followed, as before
    });

    it("takes its time over the shared words read slowly (tarteel)", () => {
      const g = new PlaceGuard(page, null, words);
      g.check(14, 0, 0, 3); g.check(14, 100, 1, 3); g.check(14, 200, 2, 3);
      for (let w = 0; w < 3; w++) expect(g.check(17, 400 + w * 900, w, 9)).toBe("pending");
      expect(g.check(15, 400 + 3 * 900, 3, 9)).toBe("follow");
    });

    it("hands back only the shared words, read from the look-alike's first", () => {
      const g = new PlaceGuard(page, null, words);
      g.check(15, 0, 0, 9);
      g.check(17, 200, 5, 9); // one stray lock deep in the look-alike
      expect(g.check(15, 400, 6, 9)).not.toBe("follow"); // words 1-5 of 15 were passed over: a jump
    });

    it("never moves the place by look-alikes alone, however many", () => {
      const g = new PlaceGuard(page, null, (i: number) => (i === 19 ? text[17].split(" ") : words(i))); // 19 opens like 15 too
      g.check(14, 0, 0, 3); g.check(14, 100, 1, 3); g.check(14, 200, 2, 3);
      expect(g.check(17, 400, 0, 9)).toBe("pending");
      expect(g.check(19, 600, 1, 9)).toBe("pending");
      expect(g.check(17, 800, 2, 9)).toBe("pending");
      expect(g.check(19, 1000, 2, 9)).toBe("pending");
      expect(g.anchor).toBe(14);
    });

    it("measures from where the reciter is: a repeat reads on past an ayah like the furthest reached", () => {
      const g = new PlaceGuard(page, null, (i: number) => (i === 16 || i === 19 ? text[17].split(" ") : words(i)));
      g.check(18, 0, 0, 9); g.check(18, 200, 8, 9); // furthest: 18; its next, 19, opens like 16
      expect(g.check(14, 400, 0, 3)).toBe("follow"); // back to repeat
      g.check(14, 600, 2, 3); g.check(15, 800, 0, 9); g.check(15, 1000, 8, 9);
      expect(g.check(16, 1200, 0, 9)).toBe("follow");
    });

    it("leaves look-alikes off the page and its neighbours to the usual rules", () => {
      const far = (i: number) => (i === 55 ? text[17].split(" ").map((w, k) => (k < 2 ? w : `x${k}`)) : words(i));
      const h = new PlaceGuard(page, null, far);
      h.check(16, 0, 7, 8); h.check(17, 300, 0, 9); h.check(17, 500, 1, 9); h.check(17, 700, 2, 9);
      expect(h.accepts(55)).toBe(false); // far away anyway
      h.check(55, 900, 2, 9); h.check(55, 1100, 3, 9);
      expect(h.check(55, 1300, 4, 9)).toBe("follow"); // three words going on there: followed, as before
    });

    it("compares the words without the Warsh tanween marks or an attached pause mark", () => {
      expect(lookAlike(["عَلِيمٌ", "حَكِيمٌ ۖ"], ["عَلِيمࣱ", "حَكِيمࣱ"]).opening).toBe(true);
    });

    it("drops the checker's mistakes in the look-alike", () => {
      const g = in180();
      expect(g.accepts(15)).toBe(false);
      expect(g.accepts(16)).toBe(true);
    });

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
