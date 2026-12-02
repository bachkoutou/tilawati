import { describe, expect, it } from "vitest";
import { annotate } from "../src/phonemes";

describe("annotate", () => {
  it("marks a long letter written at the end that the reference says short (said long at a stop)", () => {
    expect(annotate("إِلَّا", "ءiلa", false)).toBe("ءiلa+");
    expect(annotate("هُدًۭى", "هuدa", false)).toBe("هuدa+");
    expect(annotate("رَيْبَ", "رaيبa", false)).toBe("رaيبa");
  });
  it("gives an ayah's last word its case ending, said when going on", () => {
    expect(annotate("ٱلْمُفْلِحُونَ", "لمuفلiحUن", true)).toBe("لمuفلiحUن=a");
    expect(annotate("ٱلرَّحِيمِ", "رaحIم", true)).toBe("رaحIم=i");
    expect(annotate("قَدِيرٌ", "قaدIر", true)).toBe("قaدIر=u");
    expect(annotate("ٱلْمُفْلِحُونَ", "لمuفلiحUن", false)).toBe("لمuفلiحUن");
    // Only the last letter's haraka: these end on a sukun (or nothing written).
    expect(annotate("وَٱقْتَرِب", "وaقتaرiب", true)).toBe("وaقتaرiب");
    expect(annotate("حِسَابَهُم", "حiسAبaهuم", true)).toBe("حiسAبaهuم");
  });
});
