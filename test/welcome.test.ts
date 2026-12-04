// The welcome: what Tilawati does and doesn't, and the mushaf, on first open; again from About.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const html = readFileSync("index.html", "utf8");
const page = () => {
  document.documentElement.innerHTML = html.slice(html.indexOf("<head"), html.lastIndexOf("</html>")).replace(/<script[\s\S]*?<\/script>/g, "");
  // jsdom has no <dialog> methods.
  const d = document.getElementById("welcome") as HTMLDialogElement;
  d.showModal = function () { this.open = true; };
  d.close = function () { this.open = false; };
  return d;
};
const load = async () => {
  vi.resetModules();
  return import("../src/welcome");
};
const click = (sel: string) => document.querySelector<HTMLElement>(`#welcome ${sel}`)!.click();
const current = () => [...document.querySelectorAll<HTMLElement>("#welcome .welcome-slide")].findIndex((s) => s.classList.contains("current"));

beforeEach(() => localStorage.clear());

describe("the welcome", () => {
  it("is shown on first open only", async () => {
    const w = await load();
    expect(w.shouldWelcome()).toBe(true);
    const d = page();
    w.openWelcome(document, { reload: () => {} });
    expect(d.open).toBe(true);
    click(".welcome-skip");
    expect(d.open).toBe(false);
    expect((await load()).shouldWelcome()).toBe(false);
  });

  it("says what the app does, what it doesn't, and to learn from a sheikh face to face", () => {
    page();
    const text = document.getElementById("welcome")!.textContent!;
    expect(document.querySelectorAll("#welcome .welcome-slide").length).toBe(4);
    for (const s of ["كلمة سقطت أو تبدّلت", "لا يحكم على التجويد", "اقرأ على شيخ متقن، مشافهةً وجهًا لوجه"]) expect(text).toContain(s);
  });

  it("opens with the logo, says it is for the hafiz who knows the Quran well: a help for the hifz, not for tajweed", () => {
    page();
    const w = document.getElementById("welcome")!;
    expect(w.querySelector<HTMLImageElement>(".welcome-logo")!.getAttribute("src")).toBe("/icon-192.png");
    expect(w.querySelector(".welcome-logo")!.closest(".welcome-slide")).toBeNull(); // on every slide
    // First the sheikh, then who the app is for; the mushaf is chosen on the last slide.
    const slides = [...w.querySelectorAll(".welcome-slide")];
    expect(slides[0].querySelector("h2")!.textContent).toBe("لتتعلّم القرآن، اقرأ على شيخ متقن، مشافهةً وجهًا لوجه.");
    expect(slides[0].querySelector("p")!.textContent).toBe("إذا كنت متقنًا للقراءة وهدفك الحفظ والمراجعة، فتلاوتي مناسب لك.");
    expect(slides[3].querySelector("h2")!.textContent).toBe("اختر مصحفك.");
    expect(w.textContent).toContain("عونٌ على الحفظ، لا على التجويد.");
  });

  it("under the logo: the name in Arabic, and the three languages side by side", () => {
    page();
    const w = document.getElementById("welcome")!;
    const name = w.querySelector(".welcome-name")!;
    expect(name.textContent).toBe("تلاوتي");
    expect(name.getAttribute("lang")).toBe("ar");
    expect(name.hasAttribute("data-i18n")).toBe(false); // the name stays Arabic in every language
    expect([...w.querySelectorAll<HTMLInputElement>('.welcome-langs input[name="welcome-lang"]')].map((r) => r.value)).toEqual(["ar", "en", "fr"]);
  });

  it("a language tapped is kept and the page loaded again, the welcome reopening in it", async () => {
    page();
    const reload = vi.fn();
    const w = await load();
    w.openWelcome(document, { reload });
    expect(document.querySelector<HTMLInputElement>('#welcome input[value="ar"]')!.checked).toBe(true); // the page's language
    document.querySelector<HTMLInputElement>('#welcome input[value="fr"]')!.click();
    expect(JSON.parse(localStorage.getItem("tilawati-settings")!).lang).toBe("fr");
    expect(reload).toHaveBeenCalledOnce();
    expect((await load()).shouldWelcome()).toBe(true); // reopens after the reload…
    w.openWelcome(document, { reload });
    click(".welcome-skip");
    expect((await load()).shouldWelcome()).toBe(false); // …and not again once closed
  });

  it("reopens after a language change even when it was opened from About", async () => {
    localStorage.setItem("tilawati-welcomed", "1");
    page();
    const reload = vi.fn();
    (await load()).openWelcome(document, { reload });
    document.querySelector<HTMLInputElement>('#welcome input[value="en"]')!.click();
    expect((await load()).shouldWelcome()).toBe(true);
  });

  it("during a recitation, neither the language nor the mushaf changes", async () => {
    page();
    const reload = vi.fn();
    (await load()).openWelcome(document, { reload, busy: () => true });
    document.querySelector<HTMLInputElement>('#welcome input[value="fr"]')!.click();
    expect(localStorage.getItem("tilawati-settings")).toBeNull();
    expect(document.querySelector<HTMLInputElement>('#welcome input[value="ar"]')!.checked).toBe(true);
    for (let i = 0; i < 3; i++) click(".welcome-next");
    document.querySelector<HTMLInputElement>('#welcome input[value="warsh"]')!.checked = true;
    click(".welcome-start");
    expect(localStorage.getItem("tilawati-riwayah")).toBeNull();
    expect(reload).not.toHaveBeenCalled();
    // The choice isn't dropped without a word: the welcome stays open and says why.
    expect((document.getElementById("welcome") as HTMLDialogElement).open).toBe(true);
    expect(document.querySelector<HTMLElement>(".welcome-wait")!.hidden).toBe(false);
  });

  it("goes slide by slide, skip on each, the mushaf choice on the last", async () => {
    page();
    (await load()).openWelcome(document, { reload: () => {} });
    expect(current()).toBe(0);
    click(".welcome-next");
    click(".welcome-next");
    click(".welcome-next");
    expect(current()).toBe(3);
    expect(document.querySelector<HTMLElement>("#welcome .welcome-next")!.hidden).toBe(true);
    expect(document.querySelector<HTMLElement>("#welcome .welcome-start")!.hidden).toBe(false);
    expect(document.querySelector<HTMLElement>("#welcome .welcome-skip")!.hidden).toBe(true);
    expect(document.querySelectorAll('#welcome input[name="welcome-riwayah"]').length).toBe(3);
  });

  it("starting on the mushaf already chosen just closes; another one is kept and the page loaded again", async () => {
    const d = page();
    const reload = vi.fn();
    (await load()).openWelcome(document, { reload });
    expect(document.querySelector<HTMLInputElement>('#welcome input[value="hafs"]')!.checked).toBe(true);
    click(".welcome-start");
    expect(d.open).toBe(false);
    expect(reload).not.toHaveBeenCalled();

    page();
    (await load()).openWelcome(document, { reload });
    document.querySelector<HTMLInputElement>('#welcome input[value="warsh"]')!.checked = true;
    click(".welcome-start");
    expect(localStorage.getItem("tilawati-riwayah")).toBe("warsh");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("opens again from About, from the first slide", () => {
    const about = html.slice(html.indexOf('id="about-page"'), html.indexOf('id="settings-page"'));
    expect(about).toContain('id="btn-welcome"');
    expect(readFileSync("src/tilawa-demo/main.ts", "utf8")).toMatch(/\$\("btn-welcome"\)\.addEventListener\("click", \(\) => openWelcome\([\s\S]{0,120}busy/);
  });
});

describe("the disclaimer", () => {
  it("is in About and in the README", () => {
    const about = html.slice(html.indexOf('id="about-page"'), html.indexOf('id="settings-page"'));
    expect(about).toContain('data-i18n="disclaimer">تلاوتي عونٌ على المراجعة، لا يُغني عن القراءة على شيخ متقن مشافهةً.<');
    const readme = readFileSync("README.md", "utf8");
    expect(readme).toContain("تلاوتي عونٌ على المراجعة، لا يُغني عن القراءة على شيخ متقن مشافهةً.");
    expect(readme).toMatch(/Warsh/);
  });
});

describe("opening the welcome again", () => {
  it("starts from the first slide, wherever it was left; the dialog itself takes the focus", async () => {
    page();
    const w = await load();
    w.openWelcome(document, { reload: () => {} });
    const track = document.querySelector<HTMLElement>("#welcome .welcome-track")!;
    for (let i = 0; i < 3; i++) click(".welcome-next");
    track.scrollLeft = 900; // where the last slide was
    click(".welcome-start");
    w.openWelcome(document, { reload: () => {} });
    expect(track.scrollLeft).toBe(0);
    expect(current()).toBe(0);
    expect(document.activeElement).toBe(document.getElementById("welcome"));
  });
});
