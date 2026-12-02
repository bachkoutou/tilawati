import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pickLang } from "../src/lang";

describe("pickLang", () => {
  it("keeps a chosen language over the browser's", () => expect(pickLang("fr", ["ar"])).toBe("fr"));
  it("takes the first of the browser's languages it has, by its base", () => {
    expect(pickLang(null, ["de-DE", "fr-CA"])).toBe("fr");
    expect(pickLang(null, ["ar-TN", "en"])).toBe("ar");
    expect(pickLang(undefined, ["EN-gb"])).toBe("en");
  });
  it("is English for another language, nothing, or a stored value it doesn't know", () => {
    expect(pickLang(null, ["de"])).toBe("en");
    expect(pickLang(null, [])).toBe("en");
    expect(pickLang("xx", ["ar"])).toBe("ar");
  });
});

describe("the page's head script", () => {
  const html = readFileSync("index.html", "utf8");
  const script = /<script id="lang-boot">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  const cases: [unknown, string[]][] = [
    ["fr", ["ar"]],
    [null, ["de-DE", "fr-CA"]],
    [null, ["ar-TN"]],
    [null, ["de"]],
    ["xx", []],
    [undefined, ["en-GB"]],
  ];
  it.each(cases)("sets lang and dir as pickLang does (stored %s, browser %j)", (stored, languages) => {
    expect(script).not.toBe("");
    if (stored !== undefined) localStorage.setItem("tilawati-settings", JSON.stringify({ lang: stored }));
    vi.stubGlobal("navigator", { ...navigator, languages });
    new Function(script)();
    const lang = pickLang(stored, languages);
    expect(document.documentElement.lang).toBe(lang);
    expect(document.documentElement.dir).toBe(lang === "ar" ? "rtl" : "ltr");
  });

  it("survives broken settings", () => {
    localStorage.setItem("tilawati-settings", "{broken");
    vi.stubGlobal("navigator", { ...navigator, languages: ["fr"] });
    new Function(script)();
    expect(document.documentElement.lang).toBe("fr");
  });
});
