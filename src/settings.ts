export interface Settings {
  beepOn: boolean;
  /** 0.05 to 1. */
  volume: number;
  /** After a mistake: keep following ("continue"), or hold on its word until it is recited again ("stop"). */
  onMistake: "continue" | "stop";
}

const KEY = "tilawati-settings";
const DEFAULTS: Settings = { beepOn: true, volume: 1, onMistake: "continue" };

export function loadSettings(): Settings {
  let raw: Partial<Record<keyof Settings, unknown>> = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    /* broken: defaults */
  }
  return {
    beepOn: typeof raw.beepOn === "boolean" ? raw.beepOn : DEFAULTS.beepOn,
    volume: typeof raw.volume === "number" && raw.volume > 0 && raw.volume <= 1 ? raw.volume : DEFAULTS.volume,
    onMistake: raw.onMistake === "stop" || raw.onMistake === "continue" ? raw.onMistake : DEFAULTS.onMistake,
  };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode or full: keep going with in-memory values */
  }
}
