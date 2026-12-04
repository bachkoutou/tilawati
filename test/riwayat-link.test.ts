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

  it("closes About with «our other projects»: Riwayat's card, its logo, name and what it is", () => {
    const at = about.indexOf('data-i18n="other-projects">مشاريعنا الأخرى</h3>');
    expect(at).toBeGreaterThan(about.indexOf('data-i18n="code-on-github"'));
    expect(about.slice(at)).toMatch(/<a class="sister" href="https:\/\/bachkoutou.github.io\/riwayat\/" target="_blank" rel="noopener"><img src="\/riwayat-icon.png" alt="" width="52" height="52"><span><b lang="ar">روايات<\/b><small data-i18n="riwayat-about">/);
    expect(readFileSync("public/riwayat-icon.png").length).toBeGreaterThan(1000);
  });

  it("the project page has the same card, before its footer", () => {
    const site = readFileSync("site/index.html", "utf8");
    const at = site.indexOf('<section class="sister-projects">');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(site.indexOf("<footer>"));
    expect(site.slice(at)).toMatch(/<h2 data-i18n="other-projects">مشاريعنا الأخرى<\/h2>\s*<a class="sister" href="https:\/\/bachkoutou.github.io\/riwayat\/"><img src="riwayat-icon.png" alt="" width="56" height="56">/);
    expect(readFileSync("site/riwayat-icon.png").length).toBeGreaterThan(1000);
  });
});
