import { beforeEach, describe, expect, it } from "vitest";
import { chooseFont, fontFor, FONTS, storedFont } from "../src/quran-font";

beforeEach(() => localStorage.clear());

describe("the mushaf's font (the user's request, 2026-12-14: choose it, seeing each)", () => {
  it("offers Amiri, Scheherazade New (as Riwayat's review app), the King Fahd Hafs font, me_quran and the 1405 print page by page", () => {
    expect(FONTS.map((f) => f.id)).toEqual(["amiri", "scheherazade", "kfgqpc", "me_quran", "qcf1"]);
    expect(FONTS.filter((f) => f.hafsOnly).map((f) => f.id)).toEqual(["kfgqpc", "me_quran", "qcf1"]);
  });

  it("names each page's font of the 1405 print and where it is served", async () => {
    const { pageFont } = await import("../src/quran-font");
    expect(pageFont(3)).toEqual({ family: "QCF_P003", url: "/qcf/v1/p3.woff2" });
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

  it("leaves the app's own Quran text (notes, index) in Amiri with the King Fahd fonts, whose signs only the mushaf maps (review)", async () => {
    const { appQuranFont } = await import("../src/quran-font");
    const by = (id: string) => FONTS.find((f) => f.id === id)!;
    expect(appQuranFont(by("kfgqpc"))).toBeNull();
    expect(appQuranFont(by("qcf1"))).toBeNull();
    expect(appQuranFont(by("amiri"))).toBeNull();
    expect(appQuranFont(by("me_quran"))).toBe('"me_quran", "Amiri Quran", serif');
  });
});
