import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HTML_TEXTS } from "../src/i18n-html";

/** Tilawati invites the reciters who can review Warsh and Qalun to Riwayat, and links to it as a sister project. */
const html = readFileSync("index.html", "utf8");
const css = readFileSync("src/tilawa-demo/site.css", "utf8");
const JOIN = "https://bachkoutou.github.io/riwayat/#join";
const about = html.slice(html.indexOf('id="about-page"'), html.indexOf('id="settings-page"'));

describe("the way to Riwayat", () => {
  it("is in the More menu, opening Riwayat's «how to join» in a new tab", () => {
    const menu = html.slice(html.indexOf('id="more-menu"'), html.indexOf("</div>", html.indexOf('id="more-menu"')));
    expect(menu).toMatch(new RegExp(`<a id="menu-riwayat" href="${JOIN}" target="_blank" rel="noopener" role="menuitem">`));
    expect(menu).toContain('<span data-i18n="riwayat-menu">ساهم في ورش وقالون</span>');
    expect(css).toMatch(/\.more-menu :is\(button, a\) \{/);
  });

  it("invites, in About, whoever knows a skilled reciter of Warsh or Qalun", () => {
    expect(about).toMatch(new RegExp(`data-i18n-html="riwayat-invite">تعرف قارئًا متقنًا لرواية ورش أو قالون؟ [^<]*<a href="${JOIN}" target="_blank" rel="noopener">`));
    expect(HTML_TEXTS["riwayat-invite"].en).toContain(`<a href="${JOIN}" target="_blank" rel="noopener">`);
    expect(HTML_TEXTS["riwayat-invite"].fr).toContain(`<a href="${JOIN}" target="_blank" rel="noopener">`);
  });

  it("closes About with «our other projects»: Riwayat", () => {
    const last = about.slice(about.lastIndexOf("<p"));
    expect(last).toMatch(/data-i18n-html="other-projects">مشاريعنا الأخرى: <a href="https:\/\/bachkoutou.github.io\/riwayat\/"/);
  });
});
