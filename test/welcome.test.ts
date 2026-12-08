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

const step = () => document.querySelector<HTMLElement>("#welcome .welcome-step:not([hidden])")!.dataset.step;
const card = (name: string, value: string) => document.querySelector<HTMLButtonElement>(`#welcome .${name}-card[data-value="${value}"]`)!;

// Three steps (the user's request, 2026-12-07): the language, in cards; the slides (skippable); the mushaf, in cards.
describe("the welcome", () => {
  it("is shown on first open only", async () => {
    const w = await load();
    expect(w.shouldWelcome()).toBe(true);
    const d = page();
    w.openWelcome(document, { reload: () => {} });
    expect(d.open).toBe(true);
    card("lang", "ar").click();
    click(".welcome-skip");
    card("mushaf", "hafs").click();
    expect(d.open).toBe(false);
    expect((await load()).shouldWelcome()).toBe(false);
  });

  it("opens on the language: three cards, each in its own language, under the logo and the name", async () => {
    page();
    (await load()).openWelcome(document, { reload: () => {} });
    expect(step()).toBe("lang");
    const cards = [...document.querySelectorAll<HTMLElement>("#welcome .lang-card")];
    expect(cards.map((c) => c.dataset.value)).toEqual(["ar", "en", "fr"]);
    expect(cards.map((c) => c.getAttribute("lang"))).toEqual(["ar", "en", "fr"]);
    expect(cards.map((c) => c.querySelector(".card-title")!.textContent)).toEqual(["العربية", "English", "Français"]);
    expect(card("lang", "ar").getAttribute("aria-pressed")).toBe("true"); // the page's language
    const w = document.getElementById("welcome")!;
    expect(w.querySelector(".welcome-logo")!.getAttribute("src")).toBe("/icon-192.png");
    expect(w.querySelector(".welcome-name")!.textContent).toBe("تلاوتي");
    expect(w.querySelector(".welcome-name")!.hasAttribute("data-i18n")).toBe(false); // the name stays Arabic in every language
  });

  it("the page's language goes on to the slides at once; another is kept, the page loaded again, the welcome reopening on the slides", async () => {
    page();
    const reload = vi.fn();
    const w = await load();
    w.openWelcome(document, { reload });
    card("lang", "ar").click();
    expect(step()).toBe("slides");
    expect(reload).not.toHaveBeenCalled();

    page();
    w.openWelcome(document, { reload });
    card("lang", "fr").click();
    expect(JSON.parse(localStorage.getItem("tilawati-settings")!).lang).toBe("fr");
    expect(reload).toHaveBeenCalledOnce();
    expect((await load()).shouldWelcome()).toBe(true); // reopens after the reload…
    page();
    const again = await load();
    again.openWelcome(document, { reload });
    expect(step()).toBe("slides"); // …past the language
    click(".welcome-skip");
    card("mushaf", "hafs").click();
    expect((await load()).shouldWelcome()).toBe(false); // …and not again once closed
    page();
    (await load()).openWelcome(document, { reload });
    expect(step()).toBe("lang"); // opened again later (About): from the start
  });

  it("reopens after a language change even when it was opened from About", async () => {
    localStorage.setItem("tilawati-welcomed", "1");
    page();
    const reload = vi.fn();
    (await load()).openWelcome(document, { reload });
    card("lang", "en").click();
    expect((await load()).shouldWelcome()).toBe(true);
  });

  it("says what the app does, what it doesn't, and to learn from a sheikh face to face, in three slides", () => {
    page();
    const w = document.getElementById("welcome")!;
    const slides = [...w.querySelectorAll(".welcome-slide")];
    expect(slides.length).toBe(3);
    expect(slides[0].querySelector("h2")!.textContent).toBe("لتتعلّم القرآن، اقرأ على شيخ متقن، مشافهةً وجهًا لوجه.");
    expect(slides[0].querySelector("p")!.textContent).toBe("إذا كنت متقنًا للقراءة وهدفك الحفظ والمراجعة، فتلاوتي مناسب لك.");
    for (const s of ["كلمة سقطت أو تبدّلت", "لا يحكم على التجويد", "عونٌ على الحفظ، لا على التجويد."]) expect(w.textContent).toContain(s);
    expect(w.querySelectorAll(".welcome-dots span").length).toBe(3);
  });

  it("goes slide by slide; next on the last slide, or skip on any, leads to the mushaf", async () => {
    page();
    (await load()).openWelcome(document, { reload: () => {} });
    card("lang", "ar").click();
    expect(current()).toBe(0);
    click(".welcome-next");
    click(".welcome-next");
    expect(current()).toBe(2);
    expect(step()).toBe("slides");
    click(".welcome-next");
    expect(step()).toBe("mushaf");

    page();
    (await load()).openWelcome(document, { reload: () => {} });
    card("lang", "ar").click();
    click(".welcome-skip");
    expect(step()).toBe("mushaf");
  });

  it("the mushaf in three cards: the riwayah in the mushaf's font, its chain, the two experimental", () => {
    page();
    const cards = [...document.querySelectorAll<HTMLElement>("#welcome .mushaf-card")];
    expect(cards.map((c) => c.dataset.value)).toEqual(["hafs", "warsh", "qalun"]);
    expect(cards.map((c) => c.querySelector(".card-title")!.textContent)).toEqual(["حفص", "ورش", "قالون"]);
    expect(cards.map((c) => c.querySelector(".card-chain")!.textContent)).toEqual(["عن عاصم", "عن نافع من طريق الأزرق", "عن نافع من طريق أبي نشيط"]);
    expect(cards.map((c) => !!c.querySelector(".card-badge"))).toEqual([false, true, true]);
    for (const c of cards) expect(c.querySelector(".card-title")!.getAttribute("lang")).toBe("ar");
  });

  it("a mushaf card: the one already chosen just closes; another is kept and the page loaded again", async () => {
    const d = page();
    const reload = vi.fn();
    (await load()).openWelcome(document, { reload });
    expect(card("mushaf", "hafs").getAttribute("aria-pressed")).toBe("true");
    card("mushaf", "hafs").click();
    expect(d.open).toBe(false);
    expect(reload).not.toHaveBeenCalled();

    page();
    (await load()).openWelcome(document, { reload });
    card("mushaf", "warsh").click();
    expect(localStorage.getItem("tilawati-riwayah")).toBe("warsh");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("during a recitation, neither the language nor the mushaf changes, and it says why", async () => {
    page();
    const reload = vi.fn();
    (await load()).openWelcome(document, { reload, busy: () => true });
    card("lang", "fr").click();
    expect(localStorage.getItem("tilawati-settings")).toBeNull();
    expect(document.querySelector<HTMLElement>(".welcome-wait")!.hidden).toBe(false);
    card("mushaf", "warsh").click();
    expect(localStorage.getItem("tilawati-riwayah")).toBeNull();
    expect(reload).not.toHaveBeenCalled();
    expect((document.getElementById("welcome") as HTMLDialogElement).open).toBe(true);
  });

  it("opens again from About, from the start", () => {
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
  it("starts from the language and the first slide, wherever it was left; the dialog itself takes the focus", async () => {
    page();
    const w = await load();
    w.openWelcome(document, { reload: () => {} });
    card("lang", "ar").click();
    const track = document.querySelector<HTMLElement>("#welcome .welcome-track")!;
    for (let i = 0; i < 2; i++) click(".welcome-next");
    track.scrollLeft = 900; // where the last slide was
    click(".welcome-next");
    card("mushaf", "hafs").click();
    w.openWelcome(document, { reload: () => {} });
    expect(step()).toBe("lang");
    expect(track.scrollLeft).toBe(0);
    expect(current()).toBe(0);
    expect(document.activeElement).toBe(document.getElementById("welcome"));
  });
});
