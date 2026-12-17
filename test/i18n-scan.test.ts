import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { arabicLiterals, tCalls } from "./helpers/arabic-literals";

/**
 * Every Arabic text the interface shows goes through t(English, Arabic, French) (or index.html's data-i18n). The
 * Arabic left outside t() is reviewed here: the Quran and the mushaf page, data, and branches taken only in Arabic
 * (counted nouns, the summary, the microphone help), each beside its English and French ones.
 */
const WHOLE_FILES = new Set([
  "src/spike.ts", // the bare spike page, not the app
  "src/phonemes.ts", // Arabic marks, data
  "src/readable.ts", // letters and marks, data (the model's sounds written out)
  "src/madd-check.ts", // the model's sounds, data
  "src/tilawa-demo/mushaf/page.ts", // the mushaf page itself
  "src/i18n-html.ts", // the name «تلاوتي» inside the English and French texts
  "src/tune.ts", // the test bench's sensitivity panel: for the user, in Arabic, never in the public app
  "src/tune-ui.ts",
]);
const QURAN = /[ً-ْ]/; // harakat: a Quran text
const ALLOWED: Record<string, string[]> = {
  "src/diagnostics.ts": ["|ءبتثجحخدذرزسشصضطظعغفقكلمنهويںaiuAIU~"],
  "src/harakat.ts": ["|ءبتثجحخدذرزسشصضطظعغفقكلمنهويںaiuAIU~"],
  "src/install.ts": ['</li>\n           <li><span class="install-icon install-app">ت</span> '],
  "src/sessions-ui.ts": ["٠١٢٣٤٥٦٧٨٩", " س ", " د", "تنبيه واحد", "تنبيهان", "تنبيهات", "تنبيهًا", "تنبيه", "بلا أخطاء", "خطأ واحد", "خطآن", "أخطاء", "خطأً", "خطأ"],
  "src/tilawa-demo/example.ts": ["٠١٢٣٤٥٦٧٨٩", "۝"],
  "src/player.ts": ["٠١٢٣٤٥٦٧٨٩"],
  "src/mushaf-index.ts": ["، ", "٠١٢٣٤٥٦٧٨٩", "ا"], // and the search's plain alif (the hamza'd and wasl alifs found as it)
  "src/tilawa-demo/field.ts": ["، ", " كلمة"],
  "src/tilawa-demo/main.ts": [
    "الميكروفون محجوب.", "لم نجد ميكروفونًا.", "وصّل ميكروفونًا، أو أغلق التطبيقات التي قد تستخدمه، ثم حاول مرة أخرى.",
    "هذه الصفحة لا تستطيع استخدام الميكروفون.", "٠١٢٣٤٥٦٧٨٩",
    "يحتاج تلاوة الميكروفون ليسمعك. اسمح به من الأيقونة بجانب شريط العنوان (أو من إعدادات الموقع في متصفحك)، ثم حاول مرة أخرى. على الآيفون: الإعدادات › Safari › الميكروفون.",
    "المتصفحات تسمح بالميكروفون في الصفحات الآمنة (https) فقط. افتح التطبيق من عنوانه الآمن (https).",
  ],
  "src/tilawa-demo/mushaf.ts": ["بسم", "١", "سورة ", "الجزء "], // the mushaf page's header (and a digit for its font)
  "src/tilawa-demo/reader.ts": ["بسم", "سورة ", "الجزء "], // the reader's page header, as the mushaf's
  "src/tilawa-demo/verses.ts": ["سورة "], // the sideways view's surah title, as the page's
  "src/quran-font.ts": ["أميري", "مجمع الملك فهد (حفص)", "مي قرآن (me_quran)"], // the fonts' names, given to t() in Settings (main.ts)
};

describe("Arabic texts outside t()", () => {
  it("are only the reviewed ones", () => {
    const stray: string[] = [];
    for (const f of globSync("src/**/*.ts")) {
      if (WHOLE_FILES.has(f)) continue;
      for (const l of arabicLiterals(readFileSync(f, "utf8")))
        if (!l.inT && !QURAN.test(l.text) && !(ALLOWED[f] ?? []).includes(l.text)) stray.push(`${f}:${l.line} ${JSON.stringify(l.text)}`);
    }
    expect(stray).toEqual([]);
  });

  it("puts English and French in t()'s first and third places: no Arabic there, never empty", () => {
    const bad: string[] = [];
    for (const f of globSync("src/**/*.ts")) {
      if (WHOLE_FILES.has(f)) continue;
      for (const c of tCalls(readFileSync(f, "utf8")))
        if (c.empty || c.arabicOutside) bad.push(`${f}:${c.line}`);
    }
    expect(bad).toEqual([]);
  });

  it("the scanner sees Arabic or nothing in the wrong place", () => {
    expect(tCalls('t("Later", "لاحقًا", "لاحقًا")')[0].arabicOutside).toBe(true);
    expect(tCalls('t("", "نص", "x")')[0].empty).toBe(true);
    expect(tCalls('t(`a ${f(1, 2)}`, "نص", "b")')).toMatchObject([{ empty: false, arabicOutside: false }]);
  });

  it("the scanner sees a stray one, and lets t()'s through", () => {
    expect(arabicLiterals('const a = "نص"; const b = t("x", "نص", "y");').map((l) => l.inT)).toEqual([false, true]);
    expect(arabicLiterals("// \"نص\"\nconst c = `${t(\"x\", \"نص\", \"y\")} نص`;").map((l) => [l.text.trim(), l.inT])).toEqual([["نص", true], ["نص", false]]);
  });
});
