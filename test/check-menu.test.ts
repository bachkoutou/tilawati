// The player's checking button (the user's request, 2026-12-10), in place of pocket mode: one tap opens two switches,
// checking the mistakes and the beep. Checking off, Tilawati only follows; the beep off, it still checks, in silence.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { bindCheckMenu, checkMode, closeCheckMenu, renderCheck } from "../src/check-menu";

const html = readFileSync("index.html", "utf8");
const $ = (id: string) => document.getElementById(id)!;
const sw = (id: string) => $(id) as HTMLInputElement;

beforeEach(() => {
  document.documentElement.innerHTML = html.slice(html.indexOf("<head"), html.lastIndexOf("</html>")).replace(/<script[\s\S]*?<\/script>/g, "");
});

describe("the checking button", () => {
  it("replaces pocket mode in the player", () => {
    expect(document.getElementById("btn-pocket")).toBeNull();
    expect($("btn-check").closest(".listen-actions")).not.toBeNull();
  });

  it("says which of the three modes is on", () => {
    expect(checkMode({ checkOn: true, beepOn: true })).toBe("beep");
    expect(checkMode({ checkOn: true, beepOn: false })).toBe("silent");
    expect(checkMode({ checkOn: false, beepOn: true })).toBe("off");
    renderCheck(document, { checkOn: true, beepOn: false, onMistake: "continue" });
    expect($("btn-check").dataset.mode).toBe("silent");
    expect($("btn-check").getAttribute("aria-label")).toBe("تصحيح الأخطاء دون صفّارة");
    expect([sw("check-on").checked, sw("check-beep").checked, sw("check-stop").checked]).toEqual([true, false, false]);
  });

  it("opens its two switches on a tap, and closes on a tap elsewhere", () => {
    const s = { checkOn: true, beepOn: true, onMistake: "stop" as "stop" | "continue" };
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
    const s = { checkOn: true, beepOn: true, onMistake: "stop" as "stop" | "continue" };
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
    const s = { checkOn: true, beepOn: true, onMistake: "stop" as "stop" | "continue" };
    bindCheckMenu(document, s, () => {});
    sw("check-beep").checked = false;
    sw("check-beep").dispatchEvent(new Event("change"));
    expect(s).toEqual({ checkOn: true, beepOn: false, onMistake: "stop" });
    expect($("btn-check").dataset.mode).toBe("silent");
  });

  it("chooses whether to stop at a mistake or carry on", () => {
    const s = { checkOn: true, beepOn: true, onMistake: "stop" as "stop" | "continue" };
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
});
