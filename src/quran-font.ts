/**
 * Experiment (the user's request, 2026-12-14): the mushaf's font, chosen in Settings, each shown in a sample. Kept on
 * the device; the page loads again to change it (as the riwayah). A font's file is fetched only when it is shown (its
 * sample in Settings, or the mushaf), then kept by the browser.
 *
 * - Amiri Quran (OFL): the app's own, the public app's.
 * - Scheherazade New (SIL, OFL): the one Riwayat's review app shows, drawing every sign of the three texts.
 * - The King Fahd Complex's Uthmanic Hafs (v18): Hafs only (Warsh and Qalun are drawn in Amiri then).
 * - me_quran: another Uthmani font (from quran.com's repository), Hafs only.
 * - The 1405 Madinah print (QCF v1): the King Fahd Complex's page fonts, one a page, each word written by its glyph
 *   code (public/qcf/, not in git: tools/fetch-qcf.py before a build; offered only where served): the printed
 *   page itself. Hafs only.
 */

import scheherazade from "./tilawa-demo/fonts/scheherazade-new-regular.woff2?url";
import kfgqpc from "./tilawa-demo/fonts/UthmanicHafs1Ver18.woff2?url";
import meQuran from "./tilawa-demo/fonts/me_quran-2.woff2?url";
import type { Riwayah } from "./riwayah";

export type FontId = "amiri" | "scheherazade" | "kfgqpc" | "me_quran" | "qcf1";
/** `perPage`: the words are drawn in the page's own font (QCF), `family` being the one for the rest (the basmala). */
export type QuranFont = { id: FontId; family: string; file: string | null; hafsOnly: boolean; perPage?: boolean; name: [string, string, string] };

export const FONTS: QuranFont[] = [
  { id: "amiri", family: "Amiri Quran", file: null, hafsOnly: false, name: ["Amiri", "أميري", "Amiri"] },
  { id: "scheherazade", family: "Scheherazade New", file: scheherazade, hafsOnly: false, name: ["Scheherazade (as Riwayat)", "شهرزاد (كما في رِوايات)", "Scheherazade (comme Riwayat)"] },
  { id: "kfgqpc", family: "KFGQPC Hafs", file: kfgqpc, hafsOnly: true, name: ["King Fahd Complex (Hafs)", "مجمع الملك فهد (حفص)", "Complexe du roi Fahd (Hafs)"] },
  { id: "me_quran", family: "me_quran", file: meQuran, hafsOnly: true, name: ["me_quran", "مي قرآن (me_quran)", "me_quran"] },
  { id: "qcf1", family: "KFGQPC Hafs", file: kfgqpc, hafsOnly: true, perPage: true, name: ["The Madinah print (1405), page by page", "مصحف المدينة (طبعة ١٤٠٥)، صفحةً صفحة", "L'impression de Médine (1405), page par page"] },
];

/** The 1405 print's font of page p (QCF v1): its family and its file (fetched when the page is first drawn). */
export const pageFont = (p: number) => ({ family: `QCF_P${String(p).padStart(3, "0")}`, url: `/qcf/v1/p${p}.woff2` });

const KEY = "tilawati-font";
const isFont = (v: unknown): v is FontId => FONTS.some((f) => f.id === v);

/** The font chosen on this device (Amiri until one is). */
export function storedFont(): FontId {
  try {
    const v = typeof localStorage !== "undefined" && localStorage ? localStorage.getItem(KEY) : null;
    return isFont(v) ? v : "amiri";
  } catch {
    return "amiri";
  }
}

export function chooseFont(id: FontId): void {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* private mode or full: stays as it is */
  }
}

/** The font a riwayah is drawn in: the chosen one, Amiri where it is Hafs's own. */
export function fontFor(id: FontId, riwayah: Riwayah): QuranFont {
  const f = FONTS.find((x) => x.id === id) ?? FONTS[0];
  return f.hafsOnly && riwayah !== "hafs" ? FONTS[0] : f;
}

/** On the main thread: makes a font's family usable by the page (Amiri comes with the app's CSS). */
export function register(f: QuranFont): void {
  if (!f.file || typeof document === "undefined" || !document.fonts) return;
  if ([...document.fonts].some((x) => x.family.replace(/"/g, "") === f.family)) return;
  document.fonts.add(new FontFace(f.family, `url(${f.file})`));
}

/** The font of the Quran in the app's own text (notes, index), or null for Amiri: the King Fahd fonts draw some signs
 * wrong unless mapped (page.ts shape(), the mushaf only), so the app's text stays in Amiri with them. */
export const appQuranFont = (f: QuranFont): string | null => (f.file && f.family !== "KFGQPC Hafs" ? `"${f.family}", "Amiri Quran", serif` : null);
