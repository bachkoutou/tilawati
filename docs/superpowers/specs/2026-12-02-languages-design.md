# Interface languages (Arabic, English, French): design

## Intent

Tilawati's interface (menus, buttons, messages, settings, about) can be read in Arabic, English or French. The
user wants it usable by people who don't read Arabic menus comfortably. The Quran text and the mushaf never change.

## Goals

- A «اللغة · Language · Langue» choice in the settings: العربية, English, Français.
- The first time (no language chosen yet), the browser's language: the first of `navigator.languages` that is
  Arabic, English or French; another language opens in English (the user's call: browser language first; English
  for the others is ours, as more likely read than Arabic there). Settings saved before this have no language: they
  follow the browser too.
- Every text the app shows, in the chosen language: index.html, every message from TypeScript (main.ts, sessions,
  install, pocket, harakat warning labels, mic help, summaries, the field's tooltips, the mushaf's aria-labels).
- The page's direction follows the language: rtl for Arabic, ltr for English and French.

## Non-goals

- Following the browser's language after a choice was made: the setting wins.
- Translating the project page (`site/`), the README or the GitHub issue forms (already Arabic + English).
- Any language beyond these three now (adding one later should be a new column, not a refactor).

## Anti-goals

- The Quran text changing with the language: the mushaf page, the ayah text (`#ayah`, `#example-verse`) and the
  ayah numbers on the page stay as they are. Everything around them during a recitation (the place line, hints,
  the notes list and its labels, the player's aria-labels, the banner) is interface and is translated.
- A half-translated screen: a text missing in English or French is a failing test, not a fallback at run time.
- A flash of Arabic, or of the wrong direction, when the app opens in English or French.
- Breaking a recitation: the language can't change during a take.

## Constraints

- No UI framework, no i18n library (CLAUDE.md: lightness; check the bundle size).
- Keep forked Tilawa code close to upstream: its `t(en, ar)` stays, extended to `t(en, ar, fr)`.
- iOS PWA: the choice must survive a relaunch (localStorage, like the other settings).

## Approaches

1. **A setting, applied by reloading the page, the browser's language until then** (picked by the user). One stored choice; at load the page sets
   `lang`/`dir` and fills its texts. Simple and solid: everything that reads the language at load (mushaf names,
   field, digits) is right without a live re-render.
2. **Only the phone's language** (`navigator.language`), no setting: a French iPhone couldn't have Arabic.
3. **A setting applied live, without reload**: every module would have to re-render on change. More code, more
   ways to leave a stale Arabic text, for a choice made once.

## Design

- **Stored:** `settings.lang: "ar" | "en" | "fr" | null`; `null` (the default, and anything invalid) follows the
  browser. The language used is `pickLang(settings.lang, navigator.languages)`.
- **Before first paint:** a small inline script in `<head>` reads the stored settings and sets
  `<html lang dir>` (rtl only for ar), so the page opens in the right direction.
- **i18n module** (`src/tilawa-demo/i18n.ts`): `LANG` from `<html lang>`; `AR` stays (`LANG === "ar"`) for
  upstream code; `t(en, ar, fr?)`, the French falling back to nothing: every call gets its French (a test scans).
- **HTML texts:** Arabic stays written in index.html (the default, and what shows with JS off). Each text element
  gets `data-i18n="key"` (and `data-i18n-attr="aria-label"` etc. for attributes); a table
  `src/i18n-html.ts` holds `{ key: { en, fr } }`; at load, `applyHtmlTexts(LANG)` replaces them. A test checks every
  key in index.html has both, and every table key is used.
- **TypeScript texts:** Tilawati's Arabic-only strings become `t(en, ar, fr)`; Tilawa's `t(en, ar)` get their French.
  Places that branch on `AR` (surah names, digits, plurals) get a French branch: surah names in French use the
  English transliteration (`nameEn`), digits are Western in en/fr.
- **The setting:** a card in the settings page with three choices. Choosing saves and reloads the page; during a take
  the choices are disabled with a line saying it applies after the recitation.
- **The app's name (the user's choice):** always in Arabic, with "Tilawati" added in English and French: titles
  read «تلاوتي · Tilawati» (`<title>` too), sentences «تلاوتي Tilawati» ("Share تلاوتي Tilawati with…"). The Arabic
  interface keeps «تلاوتي» alone. The engine is «Tilawa» in English and French (a credit, not the app's name).
- **Manifest:** stays Arabic (the installed app's name, تلاوتي).
- **Tests:** settings validation; `t` per language; every `t(` call in src has a French argument (scan); every
  `data-i18n` key has en and fr; the head script sets `lang`/`dir` from stored settings.

## Left to the builder

The keys' names, the exact French and English wording (natural, short, the user reviews French), how the
head script and `loadSettings` share the storage key, plural forms in French.
