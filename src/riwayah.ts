/**
 * Tilawati v2 · Warsh (experimental): built with VITE_RIWAYAH=warsh, the app reads Warsh's text, pages and reference
 * (warsh/data/, served in place of public/'s files by vite.config.ts). Without it, Tilawati is exactly the Hafs app.
 */
export const WARSH = import.meta.env.VITE_RIWAYAH === "warsh";
