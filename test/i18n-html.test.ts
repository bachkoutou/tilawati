import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { applyHtmlTexts, HTML_TEXTS } from "../src/i18n-html";

const html = readFileSync("index.html", "utf8");
const used = new Set([...html.matchAll(/data-i18n(?:-label|-title|-html)?="([^"]+)"/g)].map((m) => m[1]));

describe("the page's texts", () => {
  it("has English and French for every marked text", () => {
    for (const key of used) {
      expect(HTML_TEXTS[key]?.en, key).toBeTruthy();
      expect(HTML_TEXTS[key]?.fr, key).toBeTruthy();
    }
  });
  it("has no step before a new session: «+» goes straight to the mushaf", () => {
    expect(html).not.toContain('id="new-page"');
    expect(html).not.toContain('id="passage-form"');
  });
  it("has no text left unused", () => expect(Object.keys(HTML_TEXTS).filter((k) => !used.has(k))).toEqual([]));

  beforeEach(() => {
    document.documentElement.innerHTML = html.slice(html.indexOf("<head"), html.lastIndexOf("</html>")).replace(/<script[\s\S]*?<\/script>/g, "");
  });

  it("puts French in place: texts, labels, titles, markup, the page title", () => {
    applyHtmlTexts("fr");
    expect(document.querySelector("#btn-new-session span")!.textContent).toBe("Nouvelle séance");
    expect(document.querySelector("#btn-stop")!.getAttribute("aria-label")).toBe("Pause");
    expect(document.querySelector("#btn-stop")!.getAttribute("title")).toBe("Pause");
    expect(document.querySelector(".credit a")!.textContent).toBe("Tilawa");
    expect(document.querySelector(".about-author bdi")!.textContent).toBe("Anis Berejeb");
    expect(document.title).toBe("تلاوتي · Tilawati");
    expect(document.querySelector("#beep-on")).not.toBeNull(); // a label's input stays
  });
  it("changes the page's title only for the whole page", () => {
    document.title = "x";
    const part = document.createElement("div");
    part.innerHTML = '<p data-i18n="tagline">تفرّغ لتلاوتك</p>';
    applyHtmlTexts("en", part);
    expect(part.textContent).toBe("Focus on your recitation");
    expect(document.title).toBe("x");
  });
  it("leaves the Arabic page as written", () => {
    const before = document.documentElement.innerHTML;
    applyHtmlTexts("ar");
    expect(document.documentElement.innerHTML).toBe(before);
  });
});
