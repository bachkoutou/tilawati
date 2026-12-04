/**
 * Tilawati v2 · Warsh (experimental): built with VITE_RIWAYAH=warsh, the app reads Warsh's text, pages and reference
 * (warsh/data/, served in place of public/'s files by vite.config.ts). Without it, Tilawati is exactly the Hafs app.
 */
export const WARSH = import.meta.env.VITE_RIWAYAH === "warsh";

/**
 * The ayah number shown for an ayah as the engine counts it. The Warsh build's engine counts al-Fatiha's basmala as
 * 1:1 (as Hafs does), but the Warsh mushaf doesn't number it: there, al-Fatiha shows 1 to 7, and 0 means no number.
 */
export const shownAyah = (surah: number, ayah: number): number => (WARSH && surah === 1 ? ayah - 1 : ayah);
