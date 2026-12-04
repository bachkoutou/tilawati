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
    for (const s of ["يتابعك كلمةً كلمة", "كلمة سقطت أو تبدّلت", "لا يحكم على التجويد", "اقرأ على شيخ متقن، مشافهةً وجهًا لوجه"]) expect(text).toContain(s);
  });

  it("opens with the logo, says it is for the hafiz who knows the Quran well: a help for the hifz, not for tajweed", () => {
    page();
    const w = document.getElementById("welcome")!;
    expect(w.querySelector<HTMLImageElement>(".welcome-logo")!.getAttribute("src")).toBe("/icon-192.png");
    expect(w.querySelector(".welcome-logo")!.closest(".welcome-slide")).toBeNull(); // on every slide
    expect(w.querySelector(".welcome-slide h2")!.textContent).toBe("تلاوتي للحافظ المتقن.");
    expect(w.textContent).toContain("عونٌ على الحفظ، لا على التجويد.");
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
    expect(document.querySelectorAll('#welcome input[name="welcome-riwayah"]').length).toBe(2);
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
    expect(readFileSync("src/tilawa-demo/main.ts", "utf8")).toMatch(/\$\("btn-welcome"\)\.addEventListener\("click", \(\) => openWelcome\(/);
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
