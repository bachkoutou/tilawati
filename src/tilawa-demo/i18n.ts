import { isLang, type Lang } from "../lang";

/**
 * Tilawati: the page's language comes from its <html lang>, set before paint by index.html's head script (see
 * src/lang.ts). Strings sit beside their use: t(English, Arabic, French).
 */
export const LANG: Lang = isLang(document.documentElement.lang) ? document.documentElement.lang : "ar";
export const AR = LANG === "ar";
export const t = (en: string, ar: string, fr?: string) => (LANG === "ar" ? ar : LANG === "fr" ? (fr ?? en) : en);
