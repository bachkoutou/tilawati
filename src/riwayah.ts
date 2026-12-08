/**
 * Tilawati reads three mushafs: Hafs (the default), Warsh (al-Azraq) and Qalun (Abu Nashit), both from al-Shatibiyya
 * and experimental: their rules are drafts until the reciters confirm them. The choice is kept on the device and read
 * once, when the page loads: changing it reloads the page (see chooseRiwayah), so it is a constant for the page's life.
 *
 * Warsh's and Qalun's files (riwayat's tools/tilawati_files.py, in warsh/data/ and qalun/data/) are served under
 * /warsh/ and /qalun/ (dataUrl). The test bench (tilawati-v2, built with VITE_RIWAYAH=warsh) opens on Warsh until the
 * user chooses.
 */
export type Riwayah = "hafs" | "warsh" | "qalun";

const KEY = "tilawati-riwayah";
export const isRiwayah = (v: unknown): v is Riwayah => v === "hafs" || v === "warsh" || v === "qalun";

function read(): Riwayah {
  let stored: string | null = null;
  try {
    // The pages worker has no localStorage: the main thread names it after the riwayah (mushaf.ts).
    if (typeof localStorage === "undefined" || !localStorage) {
      const name = (globalThis as { name?: unknown }).name;
      return isRiwayah(name) ? name : "hafs";
    }
    stored = localStorage.getItem(KEY);
  } catch {
    /* storage blocked (even reading `localStorage` throws then) or private mode: the default */
  }
  if (isRiwayah(stored)) return stored;
  return import.meta.env.VITE_RIWAYAH === "warsh" ? "warsh" : "hafs";
}

export const RIWAYAH: Riwayah = read();
export const WARSH = RIWAYAH === "warsh";
/** Warsh or Qalun: the KFGQPC text, with what comes with it (its font, the Madani numbering of al-Fatiha, words as
 * the reference counts them, no harakat warnings: their sounds are mapped to the nearest Hafs ones). */
export const KFGQPC = RIWAYAH !== "hafs";

/** Keeps the choice for the next page load (the caller reloads). */
export function chooseRiwayah(r: Riwayah): void {
  try {
    localStorage.setItem(KEY, r);
  } catch {
    /* private mode or full: stays as it is */
  }
}

/** Where the chosen riwayah's copy of a fixed-name file is: Warsh's under /warsh/, Qalun's under /qalun/. */
export const dataUrl = (file: string): string => (KFGQPC ? `/${RIWAYAH}${file}` : file);

/** Warsh and Qalun are drawn in Amiri Quran, as Hafs: the full naskh the reviewers' page showed on the user's iPhone
 * (the user's choice, 2026-12-08, over the King Fahd Complex's fonts: their Warsh and Qalun fonts are in the Maghribi
 * hand, their Hafs font is small). The KFGQPC texts write some signs their own way; for display only (the engine reads
 * its own reference), they become the ones Amiri Quran draws:
 * - the undotted final ya of the Maghribi hand (ے → ي), with its hamza (ۓ → ئ);
 * - the tanwin of idgham and ikhfa (ٞ ٗ ٖ → the open tanwin ࣱ ࣰ ࣲ);
 * - the imala and taqlil mark (۪ → a filled dot under the letter, ٜ, not a hollow diamond);
 * - the wasl alif, its vowel and its mark (the dot above, which crowds a damma: the user, 2026-12-08; the dot below; the
 *   round zero), as the Hafs mushaf's ٱ. An alif with its mark right on it (no vowel between) is a hamza read with
 *   tasheel, not a wasl: it stays as written, its low mark not the imala's dot (the review, 2026-12-08). */
export const forFont = (text: string): string =>
  KFGQPC
    ? text.replace(/\u06D2/g, "\u064A").replace(/\u06D3/g, "\u0626").replace(/\u065E/g, "\u08F1").replace(/\u0657/g, "\u08F0").replace(/\u0656/g, "\u08F2").replace(/\u0627[\u064E\u064F\u0650][\u06EC\u06EA\u06DF]/g, "\u0671").replace(/(?<!\u0627)\u06EA/g, "\u065C")
    : text;

/**
 * Marks the page with the chosen riwayah (html[data-riwayah]) and hides what belongs to the others ([data-only]: the
 * riwayat it is for, space-separated). Warsh and Qalun: the Quran's text outside the mushaf in the KFGQPC font
 * (fetched only then: a font is loaded when used).
 */
export function markPage(doc: Document): void {
  doc.documentElement.dataset.riwayah = RIWAYAH;
  for (const el of doc.querySelectorAll<HTMLElement>("[data-only]")) el.hidden = !el.dataset.only!.split(" ").includes(RIWAYAH);
}

/**
 * The ayah number shown for an ayah as the engine counts it. The engine counts al-Fatiha's basmala as 1:1 (as Hafs
 * does), but the Warsh and Qalun mushafs don't number it: there, al-Fatiha shows 1 to 7, and 0 means no number.
 */
export const shownAyah = (surah: number, ayah: number): number => (KFGQPC && surah === 1 ? ayah - 1 : ayah);

/** An ayah's number as the chosen mushaf prints it, for every number shown outside the page (the place line, ranges,
 * mistakes): al-Fatiha's basmala (the engine's 1:1) is told as its first ayah. */
export const ayahNumber = (surah: number, ayah: number): number => Math.max(1, shownAyah(surah, ayah));

/** Warsh's or Qalun's files, fetched once the mushaf is chosen (main.ts, when idle), so the service worker keeps them
 * all ("tilawati-warsh") and the mushaf recites offline, not only the files the pages happened to load. Hafs's are
 * kept at install. */
export async function keepForOffline(get: (url: string) => Promise<Response> = (u) => fetch(u)): Promise<void> {
  if (!KFGQPC) return;
  const files = ["/quran.json", "/mushaf.json", "/field.json", "/quran-text.txt", "/phonemes.txt", `/reference-${RIWAYAH}.json`, ...(WARSH ? ["/hafs-forms.json", "/madd-sites.json"] : [])];
  await Promise.all(files.map(dataUrl).map((u) => get(u).then((r) => r.arrayBuffer(), () => {}).catch(() => {})));
}
