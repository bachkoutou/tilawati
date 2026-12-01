import { beforeEach, describe, expect, it } from "vitest";
import { loadSettings, saveSettings } from "../src/settings";

beforeEach(() => localStorage.clear());

describe("settings", () => {
  it("defaults to beep on at full volume", () => {
    expect(loadSettings()).toEqual({ beepOn: true, volume: 1 });
  });

  it("round-trips through localStorage", () => {
    saveSettings({ beepOn: false, volume: 0.3 });
    expect(loadSettings()).toEqual({ beepOn: false, volume: 0.3 });
  });

  it("falls back to defaults for broken or out-of-range values", () => {
    localStorage.setItem("tilawati-settings", "{not json");
    expect(loadSettings()).toEqual({ beepOn: true, volume: 1 });
    localStorage.setItem("tilawati-settings", JSON.stringify({ beepOn: "yes", volume: 7 }));
    expect(loadSettings()).toEqual({ beepOn: true, volume: 1 });
  });
});
