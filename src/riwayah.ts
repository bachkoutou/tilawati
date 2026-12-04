/**
 * Tilawati reads two mushafs: Hafs (the default) and Warsh (al-Azraq, from al-Shatibiyya; experimental, its rules
 * drafts until the reciters confirm them). The choice is kept on the device and read once, when the page loads:
 * changing it reloads the page (see chooseRiwayah), so `WARSH` is a constant for the page's life.
 *
 * Warsh's files (riwayat's tools/tilawati_files.py, in warsh/data/) are served under /warsh/ (dataUrl).
 * The test bench (tilawati-v2, built with VITE_RIWAYAH=warsh) opens on Warsh until the user chooses.
 */
export type Riwayah = "hafs" | "warsh";

const KEY = "tilawati-riwayah";
const isRiwayah = (v: unknown): v is Riwayah => v === "hafs" || v === "warsh";

function read(): Riwayah {
  // The pages worker has no localStorage: the main thread names it after the riwayah (mushaf.ts).
  if (typeof localStorage === "undefined" || !localStorage) {
    const name = (globalThis as { name?: unknown }).name;
    return isRiwayah(name) ? name : "hafs";
  }
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    /* private mode: the default */
  }
  if (isRiwayah(stored)) return stored;
  return import.meta.env.VITE_RIWAYAH === "warsh" ? "warsh" : "hafs";
}

export const RIWAYAH: Riwayah = read();
export const WARSH = RIWAYAH === "warsh";

/** Keeps the choice for the next page load (the caller reloads). */
export function chooseRiwayah(r: Riwayah): void {
  try {
    localStorage.setItem(KEY, r);
  } catch {
    /* private mode or full: stays as it is */
  }
}

/** Where the chosen riwayah's copy of a fixed-name file is: Warsh's under /warsh/. */
export const dataUrl = (file: string): string => (WARSH ? `/warsh${file}` : file);

/** Warsh's font for the Quran's text outside the mushaf (the mushaf's own: mushaf/page.ts). */
const WARSH_FONT = "/warsh/fonts/scheherazade-new-regular.woff2";

/**
 * Marks the page with the chosen riwayah (html[data-riwayah]) and hides what belongs to the other ([data-only]).
 * Warsh: the Quran's text outside the mushaf in Scheherazade New (fetched only then: a font is loaded when used).
 */
export function markPage(doc: Document): void {
  doc.documentElement.dataset.riwayah = RIWAYAH;
  for (const el of doc.querySelectorAll<HTMLElement>("[data-only]")) el.hidden = el.dataset.only !== RIWAYAH;
  if (!WARSH) return;
  const style = doc.createElement("style");
  style.textContent = `@font-face { font-family: "Scheherazade New"; font-display: swap; src: url(${WARSH_FONT}) format("woff2"); }`;
  doc.head.append(style);
  doc.documentElement.style.setProperty("--quran", '"Scheherazade New", serif');
}

/**
 * The ayah number shown for an ayah as the engine counts it. The Warsh engine counts al-Fatiha's basmala as 1:1 (as
 * Hafs does), but the Warsh mushaf doesn't number it: there, al-Fatiha shows 1 to 7, and 0 means no number.
 */
export const shownAyah = (surah: number, ayah: number): number => (WARSH && surah === 1 ? ayah - 1 : ayah);
