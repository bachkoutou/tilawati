// The player's checking button (the user's request, 2026-12-10), in place of pocket mode: one tap opens three switches,
// checking the mistakes, the beep, and stopping at a mistake. Checking off, Tilawati only follows; the beep off, it still checks, in silence.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { bindCheckMenu, checkMode, closeCheckMenu, heedsChecker, renderCheck } from "../src/check-menu";

const html = readFileSync("index.html", "utf8");
const $ = (id: string) => document.getElementById(id)!;
const sw = (id: string) => $(id) as HTMLInputElement;

beforeEach(() => {
  document.documentElement.innerHTML = html.slice(html.indexOf("<head"), html.lastIndexOf("</html>")).replace(/<script[\s\S]*?<\/script>/g, "");
});

describe("the checking button", () => {
  it("sits in the player beside pocket mode, back in the notes' place (the user's request, 2026-12-13)", () => {
    expect($("btn-check").closest(".listen-actions")).not.toBeNull();
    expect($("btn-pocket").closest(".listen-actions")).not.toBeNull();
    expect($("btn-pocket").previousElementSibling!.id).toBe("btn-stop");
    const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
    expect(main).toMatch(/\$\("btn-pocket"\)\.addEventListener\("click"[\s\S]{0,200}enterPocket\(document\.body/);
    expect(main).toMatch(/t\.pocket\?\.exit\(false\)/); // a take that ends leaves pocket mode
    expect(html).toContain('data-i18n="pocket-detail"'); // and Settings says how to leave it
  });

  it("holds everything about the mistakes: the session's list opens from it (2026-12-13)", () => {
    expect($("btn-notes").closest("#check-menu")).not.toBeNull();
    expect($("btn-check").querySelector(".notes-count")).not.toBeNull();
    // Opening the list closes the menu, so the list is in view.
    expect(readFileSync("src/tilawa-demo/main.ts", "utf8")).toMatch(/\$\("btn-notes"\)\.addEventListener\("click", \(\) => \{ closeCheckMenu\(document\); toggleNotes\(document\); \}\)/);
  });

  it("says which of the three modes is on", () => {
    expect(checkMode({ checkOn: true, beepOn: true })).toBe("beep");
    expect(checkMode({ checkOn: true, beepOn: false })).toBe("silent");
    expect(checkMode({ checkOn: false, beepOn: true })).toBe("off");
    renderCheck(document, { checkOn: true, beepOn: false, onMistake: "continue", orangeOn: false });
    expect($("btn-check").dataset.mode).toBe("silent");
    expect($("btn-check").getAttribute("aria-label")).toBe("تصحيح الأخطاء دون صفّارة");
    expect([sw("check-on").checked, sw("check-beep").checked, sw("check-stop").checked, sw("check-orange").checked]).toEqual([true, false, false, false]);
  });

  it("opens its two switches on a tap, and closes on a tap elsewhere", () => {
    const s = { checkOn: true, beepOn: true, onMistake: "stop" as "stop" | "continue", orangeOn: true };
    bindCheckMenu(document, s, () => {});
    expect($("check-menu").hidden).toBe(true);
    $("btn-check").click();
    expect($("check-menu").hidden).toBe(false);
    expect($("btn-check").getAttribute("aria-expanded")).toBe("true");
    // Open, it comes in front of the hint over the page (which covered it on the iPhone).
    expect(document.body.classList.contains("check-open")).toBe(true);
    $("check-menu").click(); // inside: stays open
    expect($("check-menu").hidden).toBe(false);
    $("stage").click();
    expect($("check-menu").hidden).toBe(true);
    expect(document.body.classList.contains("check-open")).toBe(false);
    $("btn-check").click();
    closeCheckMenu(document);
    expect($("check-menu").hidden).toBe(true);
  });

  it("turns checking off and on, saying so, and the beep can't be chosen while checking is off", () => {
    const s = { checkOn: true, beepOn: true, onMistake: "stop" as "stop" | "continue", orangeOn: true };
    const seen: string[] = [];
    bindCheckMenu(document, s, () => seen.push(checkMode(s)));
    sw("check-on").checked = false;
    sw("check-on").dispatchEvent(new Event("change"));
    expect(s.checkOn).toBe(false);
    expect($("btn-check").dataset.mode).toBe("off");
    expect(sw("check-beep").disabled).toBe(true);
    expect(sw("check-stop").disabled).toBe(true);
    sw("check-on").checked = true;
    sw("check-on").dispatchEvent(new Event("change"));
    expect(sw("check-beep").disabled).toBe(false);
    expect(seen).toEqual(["off", "beep"]);
  });

  it("turns the beep off while still checking", () => {
    const s = { checkOn: true, beepOn: true, onMistake: "stop" as "stop" | "continue", orangeOn: true };
    bindCheckMenu(document, s, () => {});
    sw("check-beep").checked = false;
    sw("check-beep").dispatchEvent(new Event("change"));
    expect(s).toEqual({ checkOn: true, beepOn: false, onMistake: "stop", orangeOn: true });
    expect($("btn-check").dataset.mode).toBe("silent");
  });

  it("chooses whether to stop at a mistake or carry on", () => {
    const s = { checkOn: true, beepOn: true, onMistake: "stop" as "stop" | "continue", orangeOn: true };
    let changed = 0;
    bindCheckMenu(document, s, () => changed++);
    expect(sw("check-stop").checked).toBe(true);
    sw("check-stop").checked = false;
    sw("check-stop").dispatchEvent(new Event("change"));
    expect(s.onMistake).toBe("continue");
    sw("check-stop").checked = true;
    sw("check-stop").dispatchEvent(new Event("change"));
    expect(s.onMistake).toBe("stop");
    expect(changed).toBe(2);
  });

  it("closes on Escape", () => {
    bindCheckMenu(document, { checkOn: true, beepOn: true, onMistake: "stop", orangeOn: true }, () => {});
    $("btn-check").click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect($("check-menu").hidden).toBe(true);
  });

  it("and the More menu never stay open together", () => {
    bindCheckMenu(document, { checkOn: true, beepOn: true, onMistake: "stop", orangeOn: true }, () => {});
    $("more-menu").hidden = false;
    $("btn-check").click();
    expect($("more-menu").hidden).toBe(true);
  });
});

describe("Settings, cleaned up (the user's go, 2026-12-13)", () => {
  it("leaves checking to the player's menu, and says so", () => {
    for (const sel of ["#beep-on", 'input[name="on-mistake"]', "#harakat-on", ".check-off-note"]) expect(document.querySelector(`#settings-page ${sel}`)).toBeNull();
    expect($("settings-hint").closest("#settings-page")).not.toBeNull();
  });

  it("has language, appearance (the reader: automatic, light, dark), the mushaf font, sound (volume, a try, the tips), the sessions' backup and a closed «advanced» with diagnostics and the details", () => {
    const cards = [...document.querySelectorAll<HTMLElement>("#settings-page > .settings-card:not(#tune-card)")];
    expect(cards.map((c) => c.querySelector("h3")!.dataset.i18n)).toEqual(["language", "appearance", "mushaf-font", "sound", "backup-title", "advanced"]);
    expect([...cards[1].querySelectorAll<HTMLInputElement>('input[name="theme"]')].map((r) => r.value)).toEqual(["auto", "light", "dark"]);
    expect(cards[3].querySelector("#beep-volume")).not.toBeNull();
    expect(cards[3].querySelector("#btn-test-beep")).not.toBeNull();
    expect(cards[3].querySelector('[data-i18n="pocket-detail"]')).not.toBeNull();
    expect(cards[4].querySelector("#btn-backup")).not.toBeNull();
    const adv = cards[5] as HTMLDetailsElement;
    expect(adv.tagName).toBe("DETAILS");
    expect(adv.open).toBe(false);
    expect(adv.querySelector("#diag-on")).not.toBeNull();
    expect(adv.querySelector("#tech-list")).not.toBeNull();
  });
});

describe("what the take heeds from the checker", () => {
  it("checking on: everything", () => {
    for (const state of ["suspected", "confirmed", "resolved", "uncertain"]) {
      expect(heedsChecker(true, false, state)).toBe(true);
      expect(heedsChecker(true, true, state)).toBe(true);
    }
  });
  it("checking off: no new mistake, nor a new state of one already shown; only taking one back", () => {
    expect(heedsChecker(false, false, "suspected")).toBe(false);
    expect(heedsChecker(false, false, "confirmed")).toBe(false);
    expect(heedsChecker(false, true, "confirmed")).toBe(false); // shown before, confirmed after: no note, not saved
    expect(heedsChecker(false, true, "uncertain")).toBe(true);
    expect(heedsChecker(false, true, "resolved")).toBe(true);
    expect(heedsChecker(false, false, "uncertain")).toBe(false);
  });
});

describe("the orange warnings, from the checking menu (the user's request, 2026-12-11)", () => {
  it("turn on and off, and rest while checking is off", () => {
    const s = { checkOn: true, beepOn: true, onMistake: "stop" as "stop" | "continue", orangeOn: true };
    let changed = 0;
    bindCheckMenu(document, s, () => changed++);
    expect(sw("check-orange").checked).toBe(true);
    sw("check-orange").checked = false;
    sw("check-orange").dispatchEvent(new Event("change"));
    expect(s.orangeOn).toBe(false);
    expect(changed).toBe(1);
    s.checkOn = false;
    renderCheck(document, s);
    expect(sw("check-orange").disabled).toBe(true);
  });
});

describe("the orange switch's name (the user's choice, 2026-12-11)", () => {
  it("says what it is, tajweed notes, not its colour", async () => {
    const { HTML_TEXTS } = await import("../src/i18n-html");
    expect(html).toMatch(/data-i18n="check-orange">ملاحظات التجويد</);
    expect(HTML_TEXTS["check-orange"]).toEqual({ en: "Tajweed notes", fr: "Remarques de tajwid" });
  });
});

describe("pocket mode left when the take ends (the review, 2026-12-13)", () => {
  it("doesn't swallow the next tap: no finger ended it", () => {
    expect(readFileSync("src/tilawa-demo/main.ts", "utf8")).toContain("t.pocket?.exit(false)");
  });
});

describe("the Settings hint on Qalun (the review, 2026-12-13)", () => {
  it("doesn't name the tajweed notes, which Qalun has no switch for", () => {
    const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
    expect(main).toMatch(/if \(KFGQPC && !WARSH\) \{[\s\S]{0,200}delete \$\("settings-hint"\)\.dataset\.i18n;[\s\S]{0,120}\$\("settings-hint"\)\.textContent = t\(/);
  });
});
