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

  it("the Warsh font is one of Warsh's files", async () => {
    localStorage.setItem("tilawati-riwayah", "warsh");
    vi.resetModules();
    expect((await import("../src/tilawa-demo/mushaf/page")).FONT_FILE).toBe("/warsh/fonts/scheherazade-new-regular.woff2");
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
    expect(document.documentElement.style.getPropertyValue("--quran")).toContain("Scheherazade New");
    expect([...document.querySelectorAll("style")].some((s) => s.textContent!.includes("/warsh/fonts/scheherazade-new-regular.woff2"))).toBe(true);
  });
});

describe("choosing the mushaf in Settings", () => {
  const html = readFileSync("index.html", "utf8");
  it("offers Hafs and Warsh, Warsh marked experimental, and says when the change happens", () => {
    const settings = html.slice(html.indexOf('id="settings-page"'));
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

describe("the experimental band", () => {
  const html = readFileSync("index.html", "utf8");
  const page = () => {
    document.documentElement.innerHTML = html.slice(html.indexOf("<head"), html.lastIndexOf("</html>")).replace(/<script[\s\S]*?<\/script>/g, "");
  };

  it("shows «تجريبي» on every mushaf (the app is in beta), and a tap says why", async () => {
    page();
    (await load()).markPage(document);
    const band = () => document.getElementById("experimental-band")!;
    expect(band().hidden).toBe(false);
    expect(document.getElementById("experimental-note")!.textContent).toContain("تلاوتي في مرحلة تجريبية");
    page();
    localStorage.setItem("tilawati-riwayah", "warsh");
    (await load()).markPage(document);
    expect(band().hidden).toBe(false);
    expect(band().textContent).toContain("تجريبي");
    const note = document.getElementById(band().getAttribute("popovertarget")!)!;
    expect(note.hasAttribute("popover")).toBe(true);
    expect(note.textContent).toContain("مسودّة حتى يراجعها القرّاء");
  });

  it("sits on the screen's edge, above the pages and tab bar (pocket mode still covers it)", () => {
    const css = readFileSync("src/tilawa-demo/site.css", "utf8");
    const rule = css.slice(css.indexOf(".experimental-band {"));
    expect(rule).toMatch(/position: fixed/);
    expect(Number(rule.match(/z-index: (\d+)/)![1])).toBeGreaterThan(70);
  });
});
