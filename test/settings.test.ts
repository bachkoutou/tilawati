import { beforeEach, describe, expect, it } from "vitest";
import { loadSettings, saveSettings } from "../src/settings";

beforeEach(() => localStorage.clear());

describe("settings", () => {
  it("defaults to beep on at full volume", () => {
    expect(loadSettings()).toEqual({ beepOn: true, volume: 1, onMistake: "stop", diagnostics: false, harakat: false, hideWords: false });
  });

  it("round-trips through localStorage", () => {
    saveSettings({ beepOn: false, volume: 0.3, onMistake: "stop", diagnostics: true, harakat: true, hideWords: true });
    expect(loadSettings()).toEqual({ beepOn: false, volume: 0.3, onMistake: "stop", diagnostics: true, harakat: true, hideWords: true });
  });

  it("falls back to defaults for broken or out-of-range values", () => {
    localStorage.setItem("tilawati-settings", "{not json");
    expect(loadSettings()).toEqual({ beepOn: true, volume: 1, onMistake: "stop", diagnostics: false, harakat: false, hideWords: false });
    localStorage.setItem("tilawati-settings", JSON.stringify({ beepOn: "yes", volume: 7, onMistake: "panic", diagnostics: 1, harakat: "on", hideWords: 0 }));
    expect(loadSettings()).toEqual({ beepOn: true, volume: 1, onMistake: "stop", diagnostics: false, harakat: false, hideWords: false });
  });
});
