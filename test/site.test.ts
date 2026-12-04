import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

/** The project page (site/index.html): its own texts and scripts, run in jsdom as the browser would. */
const html = readFileSync("site/index.html", "utf8");
const scripts = [...html.matchAll(/<script(?: id="[^"]*")?>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

function load(stored: string | null, languages: string[] | undefined, extra: Record<string, unknown> = {}) {
  localStorage.clear();
  if (stored) localStorage.setItem("tilawati-site-lang", stored);
  vi.stubGlobal("navigator", { ...navigator, languages, share: undefined, clipboard: { writeText: vi.fn(() => Promise.resolve()) }, ...extra });
  document.documentElement.innerHTML = html.slice(html.indexOf("<head"), html.lastIndexOf("</html>")).replace(/<script[\s\S]*?<\/script>/g, "");
  document.documentElement.setAttribute("lang", "ar");
  for (const s of scripts) new Function(s)();
}
const text = (sel: string) => document.querySelector(sel)!.textContent!.trim();

describe("the project page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("says the app is a help for revising, no substitute for a sheikh face to face; and that it has Hafs and Warsh (experimental)", () => {
    expect(html).toMatch(/data-i18n="disclaimer">تلاوتي عونٌ على المراجعة، لا يُغني عن القراءة على شيخ متقن مشافهةً\.</);
    expect(html).toMatch(/data-i18n="f5">[^<]*حفص[^<]*ورش[^<]*قالون/);
    expect(html).toMatch(/data-i18n="f5-text">[^<]*تجريبي/);
  });

  it("says what the app says: in beta, learn from a sheikh, and who Tilawati is for", () => {
    expect(html).toMatch(/<span class="beta" data-i18n="beta">تجريبي<\/span>/);
    expect(html).toContain('data-i18n="for-whom-1">لتتعلّم القرآن، اقرأ على شيخ متقن، مشافهةً وجهًا لوجه.<');
    expect(html).toContain('data-i18n="for-whom-2">إذا كنت متقنًا للقراءة وهدفك الحفظ والمراجعة، فتلاوتي مناسب لك.<');
  });

  it("puts it on the first screen, before the buttons: what it does, and that it doesn't judge tajweed for now", () => {
    const hero = html.slice(html.indexOf('<header class="hero">'), html.indexOf("</header>"));
    const at = (s: string) => hero.indexOf(s);
    expect(at('class="for-whom"')).toBeGreaterThan(0);
    expect(at('class="for-whom"')).toBeLessThan(at('class="actions"'));
    expect(hero).toContain('data-i18n="does">يتابعك كلمةً كلمة، وينبّهك على الخطأ في الكلمات: كلمة سقطت أو تبدّلت، أو انتقال إلى موضع آخر.<');
    expect(hero).toContain('data-i18n="does-not">لا يحكم على التجويد ولا على دقائق الأداء، في هذه المرحلة.<');
  });

  it("has English and French for every marked text, and uses every one", () => {
    load(null, ["ar"]);
    const texts = (globalThis as unknown as { TEXTS?: Record<string, { en: string; fr: string }> }).TEXTS
      ?? (new Function(`${scripts[1].split("(function")[0]}; return TEXTS;`)() as Record<string, { en: string; fr: string }>);
    const used = new Set([...html.matchAll(/data-i18n(?:-html|-label)?="([^"]+)"/g)].map((m) => m[1]));
    for (const k of used) expect(texts[k]?.en && texts[k]?.fr, k).toBeTruthy();
    expect(Object.keys(texts).filter((k) => !used.has(k)).sort()).toEqual(["copy-this", "share-text"]); // read by the share button
  });

  it("opens in the browser's language, English for another, a saved choice first", () => {
    load(null, ["fr-FR"]);
    expect([document.documentElement.lang, document.documentElement.dir]).toEqual(["fr", "ltr"]);
    expect(text("[data-i18n=open]")).toBe("Ouvrir l'application");
    load(null, ["de"]);
    expect(text("[data-i18n=open]")).toBe("Open the app");
    load("ar", ["fr"]);
    expect([document.documentElement.dir, text("[data-i18n=open]")]).toEqual(["rtl", "افتح التطبيق"]);
  });

  it("switches language and back to the Arabic as written, keeping links and the name", () => {
    load(null, ["ar"]);
    const author = document.querySelector("[data-i18n-html=author]")!.innerHTML;
    (document.querySelector('[data-lang="fr"]') as HTMLButtonElement).click();
    expect(localStorage.getItem("tilawati-site-lang")).toBe("fr");
    expect(text("[data-i18n-html=author]")).toBe("Créé par Anis Berejeb");
    expect(document.querySelector("[data-i18n-html=credit] a")!.getAttribute("href")).toBe("https://tilawa.dev");
    expect(document.querySelector('[data-lang="fr"]')!.getAttribute("aria-pressed")).toBe("true");
    (document.querySelector('[data-lang="ar"]') as HTMLButtonElement).click();
    expect(document.querySelector("[data-i18n-html=author]")!.innerHTML).toBe(author);
  });

  it("shares the page's link: copied when there's no share sheet", async () => {
    load(null, ["en"]);
    (document.getElementById("share") as HTMLButtonElement).click();
    await Promise.resolve();
    await Promise.resolve();
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(location.href.split("#")[0]);
    expect(document.getElementById("share-note")!.hidden).toBe(false);
  });

  it("without a clipboard, shows the link to copy instead of saying it was copied", async () => {
    load(null, ["en"], { clipboard: undefined });
    (document.getElementById("share") as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r));
    const note = document.getElementById("share-note")!;
    expect(note.hidden).toBe(false);
    expect(note.textContent).toContain(location.href.split("#")[0]);
    expect(note.textContent).not.toContain("Link copied");
  });

  it("copies the link when the share sheet is refused, not when it's cancelled", async () => {
    const refused = vi.fn(() => Promise.reject(new DOMException("no", "NotAllowedError")));
    load(null, ["en"], { share: refused });
    (document.getElementById("share") as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r));
    expect(navigator.clipboard.writeText).toHaveBeenCalled();
    const cancelled = vi.fn(() => Promise.reject(new DOMException("no", "AbortError")));
    load(null, ["en"], { share: cancelled });
    (document.getElementById("share") as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r));
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it("reads navigator.language when there's no list", () => {
    load(null, undefined, { language: "ar-SA" });
    expect(document.documentElement.lang).toBe("ar");
  });

  it("keeps the Arabic marked as Arabic in English, and shows the page once translated", () => {
    load(null, ["en"]);
    expect(document.querySelector("h1.name")!.getAttribute("lang")).toBe("ar");
    expect(document.querySelector(".ayah")!.getAttribute("lang")).toBe("ar");
    expect(document.querySelector("[data-i18n-html=license] bdi[lang=ar]")!.textContent).toBe("تلاوتي");
    expect(document.documentElement.classList.contains("i18n-wait")).toBe(false);
  });
});
