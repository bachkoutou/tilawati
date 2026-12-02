/**
 * The interface's language: the one chosen in the settings, else the first of the browser's languages the app has,
 * else English. index.html's head script (id "lang-boot") does the same before the page paints: change both together
 * (test/lang.test.ts runs them on the same cases).
 */
export type Lang = "ar" | "en" | "fr";
export const LANGS: readonly Lang[] = ["ar", "en", "fr"];

export const isLang = (x: unknown): x is Lang => typeof x === "string" && (LANGS as readonly string[]).includes(x);

export function pickLang(stored: unknown, languages: readonly string[]): Lang {
  if (isLang(stored)) return stored;
  for (const l of languages) {
    const base = l.toLowerCase().split("-")[0];
    if (isLang(base)) return base;
  }
  return "en";
}
