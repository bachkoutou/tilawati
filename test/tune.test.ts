// @vitest-environment jsdom
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import * as harakat from "../src/harakat";
import * as guard from "../src/place-guard";
import { changed, engineValues, param, PARAMS, readTune, tunedFrom } from "../src/tune";

describe("the sensitivity panel (test bench)", () => {
  it("starts every setting at the value the app has today", () => {
    const today: Record<string, number> = {
      "orange.HEARD_MIN": harakat.HEARD_MIN,
      "orange.EXPECTED_MAX": harakat.EXPECTED_MAX,
      "orange.LAST_MIN": harakat.LAST_MIN,
      "orange.LAST_EXPECTED_MAX": harakat.LAST_EXPECTED_MAX,
      "orange.AYAH_END_MIN": harakat.AYAH_END_MIN,
      "orange.ADDED_MIN": harakat.ADDED_MIN,
      "orange.ADDED_SHORT_MAX": harakat.ADDED_SHORT_MAX,
      "orange.INSIDE_MIN": harakat.INSIDE_MIN,
      "orange.INSIDE_SHORT_MAX": harakat.INSIDE_SHORT_MAX,
      "orange.PAUSE_MS": harakat.PAUSE_MS,
      "guard.BACK": guard.BACK,
      "guard.AHEAD_WORDS": guard.AHEAD_WORDS,
      "guard.LEAVE_MS": guard.LEAVE_MS,
      "guard.ADOPT_AYAHS": guard.ADOPT_AYAHS,
      "guard.ADOPT_WORDS": guard.ADOPT_WORDS,
    };
    for (const [k, v] of Object.entries(today)) expect(param(k).def, k).toBe(v);
    for (const p of PARAMS) expect(p.def >= p.min && p.def <= p.max, p.key).toBe(true);
  });

  it("the full model by default, in the public app too (the user's decision, 2026-12-07)", () => {
    expect(param("app.tier").def).toBe(2);
  });

  it("keeps a saved value inside its range, and ignores anything else", () => {
    const v = { "checker.MIN_HARD": 9, "guard.LEAVE_MS": 2000, "orange.HEARD_MIN": "x", nope: 3 } as Record<string, unknown>;
    expect(tunedFrom(v, "checker.MIN_HARD")).toBe(param("checker.MIN_HARD").max);
    expect(tunedFrom(v, "guard.LEAVE_MS")).toBe(2000);
    expect(tunedFrom(v, "orange.HEARD_MIN")).toBe(param("orange.HEARD_MIN").def);
  });

  it("reads nothing off the test bench: the public app keeps its values", () => {
    localStorage.setItem("tilawati-tune", JSON.stringify({ "guard.LEAVE_MS": 4000 }));
    expect(readTune(false)).toEqual({});
    expect(readTune(true)).toEqual({ "guard.LEAVE_MS": 4000 });
    localStorage.setItem("tilawati-tune", "{broken");
    expect(readTune(true)).toEqual({});
  });

  it("gives the engine its own settings only, and copies only what was changed", () => {
    const v = { "checker.MIN_HARD": 1, "fuzzy.SHORT_VOWEL": 8, "tracker.CONFIRM": 5, "guard.BACK": 3, "app.greenLag": 1 };
    expect(engineValues(v)).toEqual({ "checker.MIN_HARD": 1, "fuzzy.SHORT_VOWEL": 8, "tracker.CONFIRM": 5 });
    expect(changed(v)).toEqual({ "checker.MIN_HARD": 1, "fuzzy.SHORT_VOWEL": 8, "tracker.CONFIRM": 5, "app.greenLag": 1 });
  });

  it("the engine takes a tuned value when it loads (our patch of @tilawa/core)", async () => {
    // A fresh copy of the module each time (Node keeps one per URL).
    const fuzzy = (q: string) => import(/* @vite-ignore */ `${pathToFileURL(path.resolve("node_modules/@tilawa/core/dist/engine/fuzzy.js")).href}?${q}`);
    (globalThis as { __tilawaTune?: object }).__tilawaTune = { "fuzzy.CONFUSABLE": 9 };
    expect((await fuzzy("tuned")).subCost("ص", "س")).toBe(9);
    delete (globalThis as { __tilawaTune?: object }).__tilawaTune;
    expect((await fuzzy("plain")).subCost("ص", "س")).toBe(5);
  });
});

describe("the panel's screen", () => {
  const open = async (values: Record<string, number>) => {
    const { renderTune } = await import("../src/tune-ui");
    const card = document.createElement("section");
    const log = { saved: null as Record<string, number> | null, reloads: [] as string[] };
    renderTune(card, { values, save: (v) => (log.saved = v), reload: (key) => log.reloads.push(key) });
    const q = <T extends Element>(sel: string) => card.querySelector<T>(sel)!;
    const row = (key: string) => q<HTMLElement>(`.tune-row[data-row="${key}"]`);
    const move = (key: string, v: string) => {
      const i = q<HTMLInputElement>(`[data-key="${key}"]`);
      i.value = v;
      i.dispatchEvent(new Event("input"));
    };
    return { card, log, q, row, move };
  };

  it("shows every setting, and lists the ones changed at the top, by name", async () => {
    const { card, q } = await open({ "guard.ADOPT_WORDS": 5 });
    expect(card.querySelectorAll("[data-key]").length).toBe(PARAMS.length);
    expect(q<HTMLInputElement>('[data-key="guard.ADOPT_WORDS"]').value).toBe("5");
    expect(q("#tune-changed").textContent).toContain(param("guard.ADOPT_WORDS").name);
  });

  it("moving a slider saves nothing: that setting's own Save keeps it, and applies it", async () => {
    const { log, row, move } = await open({ "guard.ADOPT_WORDS": 5 });
    move("checker.MIN_HARD", "1");
    expect(log.saved).toBeNull();
    expect(row("checker.MIN_HARD").classList.contains("draft")).toBe(true);
    // Another setting's draft isn't saved with it.
    move("checker.HELD", "6");
    row("checker.MIN_HARD").querySelector<HTMLButtonElement>(".tune-save")!.click();
    expect(log.saved).toEqual({ "guard.ADOPT_WORDS": 5, "checker.MIN_HARD": 1 });
    expect(log.reloads).toEqual(["checker.MIN_HARD"]);
  });

  it("a setting's Reset puts it back to its default, the others stay", async () => {
    const { log, row } = await open({ "guard.ADOPT_WORDS": 5, "checker.MIN_HARD": 1 });
    expect(row("checker.HELD").querySelector<HTMLButtonElement>(".tune-reset")!.disabled).toBe(true);
    row("guard.ADOPT_WORDS").querySelector<HTMLButtonElement>(".tune-reset")!.click();
    expect(log.saved).toEqual({ "checker.MIN_HARD": 1 });
    expect(log.reloads).toEqual(["guard.ADOPT_WORDS"]);
  });

  it("copies what is saved, and resets everything at once", async () => {
    const { log, q } = await open({ "guard.ADOPT_WORDS": 5, "checker.MIN_HARD": 1 });
    q<HTMLButtonElement>("#tune-copy").click();
    expect(JSON.parse(q<HTMLTextAreaElement>("#tune-text").value)).toEqual({ "guard.ADOPT_WORDS": 5, "checker.MIN_HARD": 1 });
    q<HTMLButtonElement>("#tune-reset-all").click();
    expect(log.saved).toEqual({});
    expect(log.reloads).toEqual([""]);
  });
});
