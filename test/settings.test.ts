import { beforeEach, describe, expect, it } from "vitest";
import { loadSettings, saveSettings } from "../src/settings";

beforeEach(() => localStorage.clear());

describe("settings", () => {
  it("defaults to beep on at full volume", () => {
    expect(loadSettings()).toEqual({ beepOn: true, checkOn: true, volume: 1, onMistake: "stop", diagnostics: false, harakat: false, hideWords: false, maddWarn: true, lang: null, theme: "auto" });
  });

  it("round-trips through localStorage", () => {
    saveSettings({ beepOn: false, checkOn: false, volume: 0.3, onMistake: "stop", diagnostics: true, harakat: true, hideWords: true, maddWarn: false, lang: "en", theme: "dark" });
    expect(loadSettings()).toEqual({ beepOn: false, checkOn: false, volume: 0.3, onMistake: "stop", diagnostics: true, harakat: true, hideWords: true, maddWarn: false, lang: "en", theme: "dark" });
  });

  it("falls back to defaults for broken or out-of-range values", () => {
    localStorage.setItem("tilawati-settings", "{not json");
    expect(loadSettings()).toEqual({ beepOn: true, checkOn: true, volume: 1, onMistake: "stop", diagnostics: false, harakat: false, hideWords: false, maddWarn: true, lang: null, theme: "auto" });
    localStorage.setItem("tilawati-settings", JSON.stringify({ beepOn: "yes", checkOn: "no", volume: 7, onMistake: "panic", diagnostics: 1, harakat: 0, hideWords: 0, maddWarn: "x", v: 3, lang: "xx", theme: "pink" }));
    expect(loadSettings()).toEqual({ beepOn: true, checkOn: true, volume: 1, onMistake: "stop", diagnostics: false, harakat: false, hideWords: false, maddWarn: true, lang: null, theme: "auto" });
  });

  it("turns the orange warnings off once for settings saved while they were on by default, then keeps the choice", () => {
    for (const v of [undefined, 2]) {
      localStorage.setItem("tilawati-settings", JSON.stringify({ beepOn: false, volume: 0.5, onMistake: "stop", diagnostics: false, harakat: true, hideWords: false, v }));
      expect(loadSettings()).toMatchObject({ beepOn: false, harakat: false });
    }
    saveSettings({ ...loadSettings(), harakat: true });
    expect(loadSettings().harakat).toBe(true);
  });
});
