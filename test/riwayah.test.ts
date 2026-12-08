// Two mushafs in one app: the riwayah is the user's choice (kept on the device), read once when the page loads.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Riwayah = typeof import("../src/riwayah");
const load = async (): Promise<Riwayah> => {
  vi.resetModules();
  return import("../src/riwayah");
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("the riwayah", () => {
  it("is Hafs by default", async () => {
    const r = await load();
    expect(r.RIWAYAH).toBe("hafs");
    expect(r.WARSH).toBe(false);
  });

  it("is Warsh once chosen, from the next page load", async () => {
    (await load()).chooseRiwayah("warsh");
    const r = await load();
    expect(r.RIWAYAH).toBe("warsh");
    expect(r.WARSH).toBe(true);
    r.chooseRiwayah("hafs");
    expect((await load()).WARSH).toBe(false);
  });

  it("ignores a broken stored value", async () => {
    localStorage.setItem("tilawati-riwayah", "qalun?");
    expect((await load()).RIWAYAH).toBe("hafs");
  });

  it("the test bench (VITE_RIWAYAH=warsh) opens on Warsh until the user chooses", async () => {
    vi.stubEnv("VITE_RIWAYAH", "warsh");
    expect((await load()).WARSH).toBe(true);
    localStorage.setItem("tilawati-riwayah", "hafs");
    expect((await load()).WARSH).toBe(false);
  });

  it("reads Warsh's files under /warsh/, Hafs's where they always were", async () => {
    expect((await load()).dataUrl("/quran.json")).toBe("/quran.json");
    localStorage.setItem("tilawati-riwayah", "warsh");
    expect((await load()).dataUrl("/quran.json")).toBe("/warsh/quran.json");
  });

  it("in the pages worker (no localStorage), takes the riwayah from the worker's name", async () => {
    vi.stubGlobal("localStorage", undefined);
    vi.stubGlobal("name", "warsh");
    expect((await load()).WARSH).toBe(true);
    vi.stubGlobal("name", "hafs");
    expect((await load()).WARSH).toBe(false);
  });

  it("writes the KFGQPC text's own signs as Amiri Quran draws them, for Warsh only", async () => {
    localStorage.setItem("tilawati-riwayah", "warsh");
    vi.resetModules();
    const { forFont } = await import("../src/riwayah");
    expect(forFont("شَےْءٖ")).toBe("شَيْءࣲ"); // the undotted final ya of the Maghribi hand; the open kasratan
    expect(forFont("يَسْتَهْزِۓُ")).toBe("يَسْتَهْزِئُ");
    expect(forFont("غِشَٰوَةٞ هُدىٗ")).toBe("غِشَٰوَةࣱ هُدىࣰ"); // the tanwin of idgham and ikhfa: open dammatan, fathatan
    expect(forFont("أَبْصٰ۪رِهِمْ")).toBe("أَبْصٰٜرِهِمْ"); // the imala: a filled dot under the letter, not a hollow diamond
    // The wasl alif (its vowel and the Maghribi hand's dot above it, which crowds a damma) as the Hafs mushaf's ٱ.
    expect(forFont("يَتَذَكَّرُ اُ۬لِانسَٰنُ")).toBe("يَتَذَكَّرُ ٱلِانسَٰنُ");
    expect(forFont("اَ۬لذِّكْر۪ىٰ اِ۬للَّهِ")).toBe("ٱلذِّكْرٜىٰ ٱللَّهِ");
    expect(forFont("اِ۪رْجِعِيٓ اُ۟عْبُدُواْ ا۟وْلَٰٓئِكَ")).toBe("ٱرْجِعِيٓ ٱعْبُدُواْ ا۟وْلَٰٓئِكَ"); // the same alif, its dot below or its zero; an unread alif keeps its zero
    // A hamza read with tasheel (the mark right on the alif, its vowel after) is not a wasl: it keeps its alif and mark.
    expect(forFont("اَ۬لشُّهَدَآءِ اَ۬ن")).toBe("ٱلشُّهَدَآءِ اَ۬ن");
    expect(forFont("ءَٰا۬نتُمْ")).toBe("ءَٰا۬نتُمْ");
    expect(forFont("شُهَدَآءَ ا۪ذْ")).toBe("شُهَدَآءَ ا۪ذْ"); // its low mark stays its own, not the imala's dot
    localStorage.setItem("tilawati-riwayah", "hafs");
    vi.resetModules();
    expect((await import("../src/riwayah")).forFont("هُدىٗ")).toBe("هُدىٗ");
  });
});

describe("the page, for the chosen mushaf", () => {
  const page = () => {
    const html = readFileSync("index.html", "utf8");
    document.documentElement.innerHTML = html.slice(html.indexOf("<head"), html.lastIndexOf("</html>")).replace(/<script[\s\S]*?<\/script>/g, "");
  };
  const shown = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((e) => !e.hidden).length;

  it("Hafs: no Warsh line, credits or font", async () => {
    page();
    (await load()).markPage(document);
    expect(document.documentElement.dataset.riwayah).toBe("hafs");
    expect(shown('[data-only="warsh"]')).toBe(0);
    expect(document.querySelectorAll('[data-only="warsh"]').length).toBeGreaterThanOrEqual(2); // the line, the credits
  });

  it("Warsh: its line (the tariq), its credits, and the Quran font for the text outside the mushaf", async () => {
    page();
    localStorage.setItem("tilawati-riwayah", "warsh");
    (await load()).markPage(document);
    expect(document.documentElement.dataset.riwayah).toBe("warsh");
    expect(shown('[data-only="warsh"]')).toBe(document.querySelectorAll('[data-only="warsh"]').length);
    expect(document.body.textContent).toContain("من طريق الأزرق");
    expect(document.body.textContent).toContain("مجمع الملك فهد");
    expect(document.documentElement.style.getPropertyValue("--quran")).toBe(""); // Amiri Quran, as Hafs
  });
});

describe("choosing the mushaf on the Mushafs page", () => {
  const html = readFileSync("index.html", "utf8");
  it("offers Hafs and Warsh, Warsh marked experimental, and says when the change happens", () => {
    const settings = html.slice(html.indexOf('id="mushafs-page"'), html.indexOf('id="settings-page"'));
    expect(settings).toMatch(/<input type="radio" name="riwayah" value="hafs"/);
    expect(settings).toMatch(/<input type="radio" name="riwayah" value="warsh"/);
    expect(settings).toMatch(/data-i18n="riwayah-warsh">[^<]*تجريبي/);
    expect(settings).toContain('id="riwayah-wait"');
  });
  it("the code switches it as it switches the language: kept, then the page loaded again", () => {
    const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
    expect(main).toMatch(/input\[name="riwayah"\][\s\S]*chooseRiwayah\([\s\S]*location\.reload\(\)/);
  });
});

describe("where storage is blocked", () => {
  it("opens on Hafs instead of failing to start", async () => {
    const was = Object.getOwnPropertyDescriptor(globalThis, "localStorage")!;
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => { throw new DOMException("blocked", "SecurityError"); } });
    try {
      vi.resetModules();
      expect((await import("../src/riwayah")).RIWAYAH).toBe("hafs");
    } finally {
      Object.defineProperty(globalThis, "localStorage", was);
      vi.resetModules();
    }
  });
});

describe("«تجريبي»: the app is in beta", () => {
  const html = readFileSync("index.html", "utf8");
  const page = () => {
    document.documentElement.innerHTML = html.slice(html.indexOf("<head"), html.lastIndexOf("</html>")).replace(/<script[\s\S]*?<\/script>/g, "");
  };

  it("is in the layout, never over the mushaf: under the name in the header, and in the bar above the page", () => {
    page();
    const pills = [...document.querySelectorAll<HTMLElement>(".beta-pill")];
    expect(pills.map((p) => p.parentElement!.className)).toEqual(["top", "place-row"]);
    for (const p of pills) {
      expect(p.textContent).toContain("تجريبي");
      expect(p.hasAttribute("data-only")).toBe(false); // every mushaf
    }
    expect(document.getElementById("experimental-band")).toBeNull(); // no tab fixed over the page any more
    const css = readFileSync("src/tilawa-demo/site.css", "utf8");
    expect(css.slice(css.indexOf(".beta-pill {"), css.indexOf("}", css.indexOf(".beta-pill {")))).not.toMatch(/position: (fixed|absolute)/);
  });

  it("without the Popover API (iOS 16), the note stays hidden until a tap, and a second tap hides it", async () => {
    page();
    const { wireBetaNote } = await import("../src/beta");
    wireBetaNote(document);
    const note = document.getElementById("experimental-note")!;
    expect(note.hidden).toBe(true);
    const [first, second] = document.querySelectorAll<HTMLButtonElement>(".beta-pill");
    first.click();
    expect(note.hidden).toBe(false);
    first.click();
    expect(note.hidden).toBe(true);
    second.click();
    expect(note.hidden).toBe(false);
    note.click();
    expect(note.hidden).toBe(true);
  });

  it("a tap says why, on every mushaf", async () => {
    page();
    const pill = document.querySelector<HTMLElement>(".beta-pill")!;
    const note = document.getElementById(pill.getAttribute("popovertarget")!)!;
    expect(note.hasAttribute("popover")).toBe(true);
    expect(note.textContent).toContain("تلاوتي في مرحلة تجريبية");
    expect(note.textContent).toContain("مسودّة حتى يراجعها القرّاء");
  });
});


describe("the interface's titles (the user's feedback, 2026-12-08)", () => {
  it("stay in Amiri on Warsh and Qalun: the KFGQPC fonts draw ف and ق the Maghribi way, right only in the mushaf", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync("src/tilawa-demo/site.css", "utf8");
    expect(css).toContain('--display: "Amiri Quran", "Amiri", serif;');
    for (const sel of [".welcome-name", ".mushaf-card .card-title", ".mushaf-card .card-chain", ".brand span", ".about-page .about-hero h2", ".install-app"])
      expect(css).toMatch(new RegExp(`${sel.replace(/\./g, "\\.")} \\{[^}]*var\\(--display\\)`));
    expect(readFileSync("src/riwayah.ts", "utf8")).not.toContain("--display");
  });
});

describe("the text outside the mushaf (2026-12-08)", () => {
  it("the example's words go through forFont, and an ayah ends as the mushaf's do", async () => {
    const { readFileSync } = await import("node:fs");
    const ex = readFileSync("src/tilawa-demo/example.ts", "utf8");
    expect(ex).toContain('for (const w of forFont(text).split(" ")) {');
    expect(ex).toContain("end.textContent = ayahEnd(p.from + a);");
    expect(readFileSync("src/tilawa-demo/main.ts", "utf8")).toContain("marker.textContent = ayahEnd(shown);");
  });
});
