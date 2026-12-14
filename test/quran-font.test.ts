import { beforeEach, describe, expect, it } from "vitest";
import { chooseFont, fontFor, FONTS, storedFont } from "../src/quran-font";

beforeEach(() => localStorage.clear());

describe("the mushaf's font (the user's request, 2026-12-14: choose it, seeing each)", () => {
  it("offers Amiri, Scheherazade New (as Riwayat's review app) and the King Fahd Hafs font", () => {
    expect(FONTS.map((f) => f.id)).toEqual(["amiri", "scheherazade", "kfgqpc"]);
  });

  it("keeps the choice on the device, Amiri until one is made", () => {
    expect(storedFont()).toBe("amiri");
    chooseFont("scheherazade");
    expect(storedFont()).toBe("scheherazade");
    localStorage.setItem("tilawati-font", "comic");
    expect(storedFont()).toBe("amiri");
  });

  it("draws Warsh and Qalun in Amiri when the King Fahd Hafs font is chosen (it is Hafs's)", () => {
    expect(fontFor("kfgqpc", "hafs").id).toBe("kfgqpc");
    expect(fontFor("kfgqpc", "warsh").id).toBe("amiri");
    expect(fontFor("scheherazade", "qalun").id).toBe("scheherazade");
  });
});
