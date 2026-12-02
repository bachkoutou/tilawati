# Interface languages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** the interface in Arabic, English or French: the browser's language the first time, then the settings' choice.

**Architecture:** `src/lang.ts` picks the language (pure, shared by a classic inline script in `<head>` that sets
`<html lang dir>` before paint, and by the app). index.html keeps its Arabic and marks texts with `data-i18n`; a
table gives English and French. TypeScript texts use `t(en, ar, fr)`.

**Tech Stack:** TypeScript, Vite, Vitest (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-02-languages-design.md`

## Global Constraints

- No i18n library. Bundle size checked at the end (main chunk now 114.5 kB, 45.2 kB gzip).
- The Quran text, `#ayah`, `#example-verse`, the mushaf page and its ayah numbers never change with the language.
- The name: Arabic «تلاوتي» alone in Arabic; «تلاوتي · Tilawati» in en/fr titles, «تلاوتي Tilawati» in en/fr sentences.
- The engine: «Tilawa» in en/fr. Surah names in en/fr: the Latin transliteration (`nameEn`). Digits: Western in en/fr.
- Missing en or fr text = failing test, never a run-time fallback.

## Review Focus

- A stored language that's invalid or from an older version: follows the browser.
- `navigator.languages` empty, or "fr-CA", "en-GB", "ar-TN": the base language counts.
- The head script and `pickLang` disagree: the page's direction and the texts would differ (test both on the same inputs).
- A text set later by code over a `data-i18n` element (code wins): no `data-i18n` on elements whose text code sets.
- Changing language during a take: impossible (choices disabled).

---

### Task 1: Picking the language

**Files:** Create `src/lang.ts`, `test/lang.test.ts`. Modify `src/settings.ts` (+ `lang: Lang | null`, default null),
`test/settings.test.ts`, `index.html` (inline `<script>` in `<head>`, before the stylesheet), `src/tilawa-demo/i18n.ts`.

**Interfaces:**
- Produces: `type Lang = "ar" | "en" | "fr"`; `pickLang(stored: unknown, languages: readonly string[]): Lang`;
  `LANG: Lang` (from `<html lang>`), `AR: boolean`, `t(en: string, ar: string, fr: string): string` in i18n.ts (fr required from Task 3).

- [x] Tests: `pickLang("fr", ["ar"])` = fr; `pickLang(null, ["de-DE","fr-CA"])` = fr; `pickLang(null, ["de"])` = en;
  `pickLang("xx", [])` = en; `pickLang(null, ["ar-TN"])` = ar. The head script (read from index.html, run in jsdom
  with stored settings and a stubbed `navigator.languages`) sets `lang` and `dir` as `pickLang` decides, for each case.
  Settings: `lang` defaults to null, keeps "en", drops "xx".
- [x] Implement. `t`'s French is optional here (`fr?: string`, English shown meanwhile); Task 3 makes it required.
- [x] Commit.

### Task 2: HTML texts

**Files:** Create `src/i18n-html.ts`, `test/i18n-html.test.ts`. Modify `index.html`, `src/tilawa-demo/main.ts` (call
`applyHtmlTexts(LANG)` first thing).

**Interfaces:** `HTML_TEXTS: Record<string, { en: string; fr: string }>`; `applyHtmlTexts(lang: Lang, root?: ParentNode)`:
for `ar` nothing; else `[data-i18n]` → textContent, `[data-i18n-label]` → aria-label, `[data-i18n-placeholder]`,
`[data-i18n-title]`; `document.title`.

- [x] Tests: every key in index.html exists in the table with non-empty en and fr; every table key is used;
  `applyHtmlTexts("fr")` replaces a sample; `"ar"` leaves the page as written.
- [x] Mark every visible Arabic text and Arabic aria-label in index.html (not `#ayah`, `#example-verse`); fill en/fr.
- [x] Commit.

### Task 3: TypeScript texts

**Files:** Modify `src/tilawa-demo/main.ts`, `example.ts`, `lib/explain.ts`, `mushaf.ts`, `mushaf/page.ts`, `field.ts`,
`src/sessions-ui.ts`, `src/install.ts`, `src/harakat.ts` (labels only), `src/pocket.ts`, `src/wakelock.ts` as found.
Test: `test/i18n-scan.test.ts`.

- [x] Test: scanning `src/**/*.ts` (not `spike.ts`, `phonemes.ts`, comments): no Arabic string literal outside a
  `t(` call, except a list of allowed ones (Quran data, the name «تلاوتي», token tables); every `t(` call has 3 arguments
  (typecheck already enforces).
- [x] Convert: `AR ?` branches become per-language (`LANG`), digits via a `num(n)` helper (Arabic-Indic only in ar).
- [x] Commit.

### Task 4: The setting

**Files:** Modify `index.html` (a settings card «اللغة» with three radio buttons), `src/tilawa-demo/main.ts`.

- [x] Choosing saves `settings.lang` and reloads; disabled with a note while a take runs. The current one checked
  (the picked language, also when it came from the browser).
- [x] Check in Chrome in all three languages: home, settings, about, a take with the fake microphone, a summary;
  direction right; no Arabic left in en/fr outside the Quran and the name. Bundle size.
- [x] Commit, PR, `/code-review`, merge.
