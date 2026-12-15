import { isLang, type Lang } from "./lang";
import { KFGQPC } from "./riwayah";

export interface Settings {
  beepOn: boolean;
  /** Mistakes checked while reciting (the player's checking button). Off: Tilawati only follows, nothing in red. */
  checkOn: boolean;
  /** 0.05 to 1. */
  volume: number;
  /** After a mistake: keep following ("continue"), or hold on its word until it is recited again ("stop"). */
  onMistake: "continue" | "stop";
  /** Record what the model hears in each take, as a report to copy (see diagnostics.ts). */
  diagnostics: boolean;
  /** Orange warnings for harakat and madd heard wrong (experimental, see harakat.ts). Off by default. */
  harakat: boolean;
  /** Hifz mode: while reciting, the words stay hidden until recited (a toggle in the player). */
  hideWords: boolean;
  /** Warsh: the orange warnings for madds held short (madd-check.ts), from the checking menu. On by default. */
  maddWarn: boolean;
  /** The interface's language; null: the browser's (see lang.ts). */
  lang: Lang | null;
  /** Experiment (the reader, 2026-12-14): the mushaf's look, light or dark; "auto": the phone's. */
  theme: Theme;
}
export type Theme = "auto" | "light" | "dark";

const KEY = "tilawati-settings";
/** 2: the orange warnings became on by default. 3: off by default again (the user's decision, 2026-12-09: they do not
 * work well enough yet); settings saved before version 3 fall back to the new default (off) once, a choice to keep them
 * on included (a stored true cannot tell it from the old default). */
const VERSION = 3;
const DEFAULTS: Settings = { beepOn: true, checkOn: true, volume: 1, onMistake: "stop", diagnostics: false, harakat: false, hideWords: false, maddWarn: true, lang: null, theme: "auto" };

export function loadSettings(): Settings {
  let raw: Partial<Record<keyof Settings | "v", unknown>> = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    /* broken: defaults */
  }
  return {
    beepOn: typeof raw.beepOn === "boolean" ? raw.beepOn : DEFAULTS.beepOn,
    checkOn: typeof raw.checkOn === "boolean" ? raw.checkOn : DEFAULTS.checkOn,
    volume: typeof raw.volume === "number" && raw.volume > 0 && raw.volume <= 1 ? raw.volume : DEFAULTS.volume,
    onMistake: raw.onMistake === "stop" || raw.onMistake === "continue" ? raw.onMistake : DEFAULTS.onMistake,
    diagnostics: typeof raw.diagnostics === "boolean" ? raw.diagnostics : DEFAULTS.diagnostics,
    // Warsh and Qalun: off, their sounds being mapped to the nearest Hafs ones (src/riwayah.ts).
    harakat: KFGQPC ? false : raw.v === VERSION && typeof raw.harakat === "boolean" ? raw.harakat : DEFAULTS.harakat,
    hideWords: typeof raw.hideWords === "boolean" ? raw.hideWords : DEFAULTS.hideWords,
    maddWarn: typeof raw.maddWarn === "boolean" ? raw.maddWarn : DEFAULTS.maddWarn,
    lang: isLang(raw.lang) ? raw.lang : DEFAULTS.lang,
    theme: raw.theme === "light" || raw.theme === "dark" || raw.theme === "auto" ? raw.theme : DEFAULTS.theme,
  };
}

export function saveSettings(s: Settings): void {
  try {
    // Warsh and Qalun turn the warnings off for the page, not for good: the stored choice (Hafs's) stays as it was.
    const harakat = KFGQPC ? storedHarakat() : s.harakat;
    localStorage.setItem(KEY, JSON.stringify({ ...s, harakat, v: VERSION }));
  } catch {
    /* private mode or full: keep going with in-memory values */
  }
}

/** The harakat choice as stored (as loadSettings reads it on Hafs). */
function storedHarakat(): boolean {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
    return raw.v === VERSION && typeof raw.harakat === "boolean" ? raw.harakat : DEFAULTS.harakat;
  } catch {
    return DEFAULTS.harakat;
  }
}
