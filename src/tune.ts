/**
 * The test bench's sensitivity panel: every number that decides when a word turns green, red or orange, for the user
 * to try on the phone and send back the values that feel right (they then become the public app's defaults, with a
 * yes). On the test bench only (VITE_RIWAYAH=warsh): the public app never reads the saved values, but runs on the
 * defaults (riwayah.on, riwayah.warsh: changing a default changes the public app).
 *
 * Three kinds: the app's own (when the red shows, the green, the jumps: PlaceGuard), the orange warnings' (harakat.ts),
 * and the engine's (strictness), which our patch of @tilawa/core (patches/) reads from `globalThis.__tilawaTune` when
 * its modules load. So this module is imported first in main.ts, and a change applies after a reload.
 */

export type Group = "red" | "green" | "jump" | "strict" | "riwayah" | "madd" | "orange" | "model";
export interface Param {
  key: string;
  group: Group;
  /** The setting's name and what it does, in Arabic (the panel is the user's). */
  name: string;
  help: string;
  def: number;
  min: number;
  max: number;
  step: number;
  /** Named values (a choice or an on/off), else a slider. */
  choices?: [number, string][];
}

export const GROUPS: [Group, string][] = [
  ["red", "الأحمر: متى يظهر الخطأ"],
  ["green", "الأخضر: متابعة القراءة"],
  ["jump", "الانتقال إلى موضع آخر"],
  ["strict", "الصرامة: متى تُعدّ الكلمة خطأ (من محرّك تلاوة)"],
  ["riwayah", "قراءة حفص في ورش (فَلَا ووَلَا، مَلِكِ ومَالِكِ)"],
  ["madd", "مدود ورش بالزمن (اللين قبل الهمز، المنفصل)"],
  ["orange", "البرتقالي: تنبيهات التشكيل والمد (حفص فقط)"],
  ["model", "النموذج"],
];

const ON_OFF: [number, string][] = [[1, "يعمل"], [0, "متوقّف"]];

export const PARAMS: Param[] = [
  // The red.
  { key: "app.confirmMs", group: "red", name: "متى يُحكم على الكلمة", def: 0, min: 0, max: 3000, step: 100,
    help: "٠: بعد أن تبدأ الكلمة التالية (الحالي). غير ذلك: بعد هذا العدد من الأجزاء من الألف من الثانية، ولو لم تبدأ التالية. أقل = أحمر أسرع، لكن الوقفة قد تُعدّ خطأ." },
  { key: "app.redOn", group: "red", name: "متى يتلوّن بالأحمر", def: 0, min: 0, max: 1, step: 1, choices: [[0, "عند أول شك (الحالي)"], [1, "عند التأكّد فقط"]],
    help: "عند أول شك: أسرع، وقد يُرفع الأحمر إن تبيّن أنه ليس خطأ. عند التأكّد: أبطأ وأقل أخطاءً كاذبة." },
  { key: "app.minConfidence", group: "red", name: "الثقة الدنيا", def: 0.6, min: 0.3, max: 0.95, step: 0.05,
    help: "كم يجب أن يكون المحرّك متأكدًا ليعلن خطأ. أعلى = أحمر أقل (وأخطاء تفوت). أدنى = أحمر أكثر." },
  // The green.
  { key: "app.greenLag", group: "green", name: "تأخير الأخضر", def: 0, min: 0, max: 2, step: 1,
    help: "كم كلمة يتأخر الأخضر عمّا يظنه المحرّك. ١: لا يسبقك الأخضر، لكنه يبدو متأخرًا قليلًا." },
  { key: "tracker.CONFIRM", group: "green", name: "أصوات قبل التقدّم", def: 3, min: 1, max: 12, step: 1,
    help: "كم صوتًا يجب أن يُسمع ويطابق قبل أن يتقدّم الموضع. أكثر = لا يسبقك الأخضر، لكنه أبطأ." },
  { key: "tracker.CONFIRM_COST", group: "green", name: "دقّة المطابقة قبل التقدّم", def: 0.34, min: 0.1, max: 0.8, step: 0.02,
    help: "كم يُسمح من الاختلاف في تلك الأصوات. أقل = أدق وأبطأ." },
  { key: "tracker.WEAK_COST", group: "green", name: "متى يبحث في مكان آخر", def: 0.3, min: 0.1, max: 0.8, step: 0.02,
    help: "إذا ابتعدت القراءة عن الموضع بأكثر من هذا، يبحث المحرّك في القرآن كله أيضًا. أقل = يبحث أسرع (وقد يقفز أكثر)." },
  // Jumps (our PlaceGuard).
  { key: "guard.ADOPT_WORDS", group: "jump", name: "كلمات قبل اتباع القفزة", def: 3, min: 1, max: 10, step: 1,
    help: "كم كلمة متتالية في الموضع الآخر قبل أن يتبعك التطبيق إليه. أكثر = نهايات الآيات المتشابهة (وَلَهُمْ عَذَابٌ …) لا تسحبك." },
  { key: "guard.LEAVE_MS", group: "jump", name: "مدّة قبل عدّ القفزة خطأ", def: 1500, min: 0, max: 5000, step: 250,
    help: "كم يجب أن تبقى في موضع بعيد (بالأجزاء من الألف من الثانية) قبل أن يُعدّ خروجًا عن الموضع." },
  { key: "guard.ADOPT_AYAHS", group: "jump", name: "آيات قبل اتباع القفزة", def: 3, min: 1, max: 8, step: 1,
    help: "أو كم آية مختلفة تقرأ هناك قبل أن يتبعك." },
  { key: "guard.AHEAD_WORDS", group: "jump", name: "كلمات يمكن تخطّيها إلى الأمام", def: 0, min: 0, max: 8, step: 1,
    help: "كم كلمة يمكن أن يتخطّاها الموضع إلى الأمام دون أن يُعدّ قفزة. أقل = لا يسبقك الأخضر بعيدًا." },
  { key: "guard.BACK", group: "jump", name: "آيات إلى الوراء للتكرار", def: 3, min: 1, max: 10, step: 1,
    help: "كم آية يمكن أن ترجع لتعيد دون أن يُعدّ قفزة." },
  // Strictness (the engine's).
  { key: "checker.MIN_HARD", group: "strict", name: "أخطاء الحروف لتُعدّ الكلمة خطأ", def: 2, min: 1, max: 4, step: 1,
    help: "كم حرفًا يجب أن يختلف لتُعدّ الكلمة خطأ. ١ = أشد (يلتقط أخطاء أصغر، وأحمر كاذب أكثر)." },
  { key: "checker.WRONG", group: "strict", name: "حدّ الاختلاف الكلي", def: 0.3, min: 0.1, max: 0.8, step: 0.05,
    help: "كم يجب أن تختلف الكلمة كلها عمّا هو مكتوب. أقل = أشد." },
  { key: "checker.HELD", group: "strict", name: "ثمن الصوت الممدود أو المقصور", def: 2, min: 0, max: 10, step: 1,
    help: "صوت أطول أو أقصر بجانب نفسه (مثل إنّا بدل إنّنا). ١٠ = مثل حرف كامل. أعلى = أشد." },
  { key: "checker.SOFT", group: "strict", name: "ثمن الحركات والمد", def: 3, min: 0, max: 10, step: 1,
    help: "تغيير حركة أو مد عند الحكم على الكلمة. ١٠ = مثل حرف كامل. أعلى = أشد (مَلِكِ ومَالِكِ)." },
  { key: "fuzzy.SHORT_VOWEL", group: "strict", name: "ثمن حركة بحركة", def: 5, min: 0, max: 10, step: 1,
    help: "فتحة بدل كسرة مثلًا، في المتابعة والحكم. ١٠ = مثل حرف كامل." },
  { key: "fuzzy.LENGTH_CHANGE", group: "strict", name: "ثمن طول الصوت", def: 2, min: 0, max: 10, step: 1,
    help: "مد أطول أو أقصر، أو غنّة أطول أو أقصر. ١٠ = مثل حرف كامل." },
  { key: "fuzzy.CONFUSABLE", group: "strict", name: "ثمن الحروف المتقاربة", def: 5, min: 0, max: 10, step: 1,
    help: "ص وس، ض ود، ط وت، ق وك، ذ وز، ث وس، ه وح، ع وء. ١٠ = مثل أي حرف آخر." },
  { key: "checker.SUPPORT", group: "strict", name: "وضوح السماع", def: 10, min: 0, max: 30, step: 1,
    help: "بكم يجب أن تغلب الكلمة المسموعة الكلمة المكتوبة ليقوم الخطأ. أقل = أشد (وأخطاء كاذبة أكثر مع ميكروفون ضعيف)." },
  { key: "checker.UNSURE", group: "strict", name: "حدّ السماع غير الأكيد", def: 0.8, min: 0, max: 1, step: 0.05,
    help: "إن سُمعت الحروف المختلفة بثقة أقل من هذا، يُطلب ضعف الوضوح. أقل = أشد." },
  { key: "checker.MIN_COVERAGE", group: "strict", name: "ما يكفي لعدّ الكلمة مقروءة", def: 0.5, min: 0.1, max: 1, step: 0.05,
    help: "كم من الكلمة يجب أن يُسمع لتُعدّ مقروءة، وإلا فهي ناقصة. أعلى = يلتقط الكلمات المبتلعة أكثر." },
  { key: "checker.MIN_ADDED", group: "strict", name: "أصوات لتُعدّ كلمة زائدة", def: 3, min: 1, max: 8, step: 1,
    help: "كم صوتًا زائدًا بين كلمتين ليُعدّ كلمة زائدة. أقل = أشد." },
  { key: "checker.JUMP_WORDS", group: "strict", name: "كلمات قبل عدّ القفزة مقصودة (الحفظ)", def: 4, min: 1, max: 10, step: 1,
    help: "في مقطع محدّد: كم كلمة خارجه قبل أن تُعدّ قفزة مقصودة لا خطأ." },
  // A Warsh word read the Hafs way (ours, riwayah-check.ts).
  { key: "riwayah.on", group: "riwayah", name: "كشف قراءة حفص", def: 1, min: 0, max: 1, step: 1, choices: ON_OFF,
    help: "الكلمات التي يقرؤها حفص بغير قراءة ورش: إن سُمعت بقراءة حفص تُعدّ خطأ." },
  { key: "riwayah.MARGIN", group: "riwayah", name: "وضوح قراءة حفص", def: 4, min: 0, max: 15, step: 0.5,
    help: "بكم يجب أن تغلب قراءة حفص قراءة ورش في السماع لتُعدّ خطأ. أقل = أشد (وأحمر كاذب أكثر)." },
  { key: "riwayah.warsh", group: "riwayah", name: "كشف قراءة ورش (مصحف حفص)", def: 1, min: 0, max: 1, step: 1, choices: ON_OFF,
    // Its default is the public Hafs app's too (riwayahCheckWanted): off the bench `tuned` gives the defaults.
    help: "في مصحف حفص: الكلمات التي يقرؤها ورش بغير قراءة حفص (مِنَ ٱلْأَمْرِ قُرئت «مِنَ لَمْرِ»): إن سُمعت بقراءة ورش تُعدّ خطأ." },
  { key: "riwayah.ya", group: "riwayah", name: "ياء الإضافة", def: 0, min: 0, max: 1, step: 1, choices: ON_OFF,
    help: "فتح ياء الإضافة أو إسكانها (فَطَرَنِيَ، عِندِيَ، مَعِي). متوقّف حتى يؤكّد القرّاء قاعدتنا: قارئ متقن قرأ كثيرًا منها بخلافها." },
  { key: "madd.on", group: "madd", name: "توقيت مدود ورش", def: 1, min: 0, max: 1, step: 1, choices: ON_OFF,
    help: "يقيس طول المدّ بحركات القارئ القصيرة: اللين قبل الهمز (شَيْءٍ) والمنفصل." },
  { key: "madd.LEEN_MIN", group: "madd", name: "أقصر لين مقبول", def: 2, min: 1, max: 4, step: 0.25,
    help: "اللين قبل الهمز أقصر من هذا (بالحركات القصيرة للقارئ) يصير برتقاليًا. قيس: ورش ٤، حفص ١." },
  { key: "madd.MUNFASIL_MIN", group: "madd", name: "أقصر منفصل مقبول (على القراءة كلها)", def: 11.5, min: 5, max: 16, step: 0.5,
    help: "وسيط المدود المنفصلة في القراءة أقصر من هذا يظهر تنبيهًا في آخرها. قيس: ورش ١٤٫٧، حفص ٨٫٨." },
  { key: "madd.MUNFASIL_COUNT", group: "madd", name: "أقل عدد من المنفصل للحكم", def: 8, min: 3, max: 30, step: 1,
    help: "لا يُحكم على المنفصل قبل هذا العدد في القراءة." },
  { key: "riwayah.MARGIN_HAMZA", group: "riwayah", name: "وضوح الهمزة", def: 2.5, min: 0, max: 15, step: 0.5,
    help: "مثله للكلمات التي لا تختلف إلا بالهمزة (يُومِنُونَ، بِالَاخِرَةِ): صوت قصير، فالفرق أصغر. أقل = أشد." },
  { key: "riwayah.layer", group: "riwayah", name: "طبقة النموذج", def: 0, min: 0, max: 2, step: 1, choices: [[0, "تلقائي: المبكرة للهمزة"], [1, "المبكرة"], [2, "الأخيرة"]],
    help: "الطبقة الأخيرة تعلّمت ورشًا حتى صارت تسمع «يُومِنُونَ» ولو قيل «يُؤْمِنُونَ». المبكرة تسمع ما قيل." },
  // Orange (ours, harakat.ts).
  { key: "orange.haraka", group: "orange", name: "تنبيه الحركة", def: 1, min: 0, max: 1, step: 1, choices: ON_OFF, help: "حركة سُمعت حركةً أخرى." },
  { key: "orange.madd", group: "orange", name: "تنبيه المد القصير", def: 1, min: 0, max: 1, step: 1, choices: ON_OFF, help: "مد سُمع حركة قصيرة." },
  { key: "orange.added", group: "orange", name: "تنبيه المد الزائد", def: 1, min: 0, max: 1, step: 1, choices: ON_OFF, help: "حركة قصيرة سُمعت ممدودة." },
  { key: "orange.HEARD_MIN", group: "orange", name: "الثقة بما سُمع", def: 0.5, min: 0.2, max: 0.95, step: 0.05,
    help: "كم يجب أن يكون النموذج متأكدًا من الحركة التي سمعها. أعلى = برتقالي أقل." },
  { key: "orange.EXPECTED_MAX", group: "orange", name: "الشك في الحركة الصحيحة", def: 0.25, min: 0.02, max: 0.6, step: 0.01,
    help: "ويجب ألا يسمع الحركة الصحيحة بأكثر من هذا. أقل = برتقالي أقل." },
  { key: "orange.LAST_MIN", group: "orange", name: "آخر الكلمة: الثقة بما سُمع", def: 0.6, min: 0.2, max: 0.95, step: 0.05,
    help: "حركة آخر الكلمة (الإعراب) تُسمع أقل وضوحًا. أعلى = برتقالي أقل." },
  { key: "orange.LAST_EXPECTED_MAX", group: "orange", name: "آخر الكلمة: الشك في الصحيحة", def: 0.3, min: 0.02, max: 0.6, step: 0.01,
    help: "أقل = برتقالي أقل على أواخر الكلمات." },
  { key: "orange.AYAH_END_MIN", group: "orange", name: "آخر الآية عند الوصل", def: 0.5, min: 0.2, max: 0.95, step: 0.05,
    help: "حركة آخر الآية عند وصلها بالتالية. أعلى = برتقالي أقل." },
  { key: "orange.INSIDE_MIN", group: "orange", name: "حركة داخل الكلمة مُدّت", def: 0.6, min: 0.2, max: 0.95, step: 0.05,
    help: "الثقة بالمد المسموع. أعلى = برتقالي أقل." },
  { key: "orange.INSIDE_SHORT_MAX", group: "orange", name: "… والشك في القصيرة", def: 0.3, min: 0.02, max: 0.6, step: 0.01,
    help: "أقل = برتقالي أقل." },
  { key: "orange.ADDED_MIN", group: "orange", name: "مد زائد: الثقة بالمد", def: 0.5, min: 0.2, max: 0.95, step: 0.05,
    help: "أعلى = برتقالي أقل." },
  { key: "orange.ADDED_SHORT_MAX", group: "orange", name: "مد زائد: الشك في القصيرة", def: 0.5, min: 0.02, max: 0.8, step: 0.02,
    help: "أقل = برتقالي أقل." },
  { key: "orange.PAUSE_MS", group: "orange", name: "الوقفة قبل الحكم على الكلمة", def: 1200, min: 300, max: 4000, step: 100,
    help: "إذا وقفت على كلمة، بعد كم يُحكم على حركاتها." },
  // The model.
  // The full model for everyone (the user's decision, 2026-12-07): heavier to load, more accurate.
  { key: "app.tier", group: "model", name: "حجم النموذج", def: 2, min: 0, max: 2, step: 1, choices: [[0, "تلقائي"], [1, "خفيف"], [2, "كامل (أدق، أثقل)"]],
    help: "الكامل أدق في السماع لكنه أثقل على الهاتف وأبطأ تحميلًا." },
];

const BY_KEY = new Map(PARAMS.map((p) => [p.key, p]));
export function param(key: string): Param {
  const p = BY_KEY.get(key);
  if (!p) throw new Error(`no setting ${key}`);
  return p;
}

const KEY = "tilawati-tune";
/** The test bench only: the public app never reads the panel's values. */
export const TUNABLE = import.meta.env.VITE_RIWAYAH === "warsh";

/** The saved values (only on the test bench), as saved: read them with tunedFrom. */
export function readTune(enabled = TUNABLE): Record<string, unknown> {
  if (!enabled) return {};
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
export function saveTune(values: Record<string, number>) {
  localStorage.setItem(KEY, JSON.stringify(changed(values)));
}

/** A setting's value: the saved one, kept inside its range, else its default. */
export function tunedFrom(values: Record<string, unknown>, key: string): number {
  const p = param(key), v = values[key];
  return typeof v === "number" && Number.isFinite(v) ? Math.min(p.max, Math.max(p.min, v)) : p.def;
}

/** The values that differ from the defaults: what "copy" sends back. */
export function changed(values: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of PARAMS) if (p.key in values && tunedFrom(values, p.key) !== p.def) out[p.key] = tunedFrom(values, p.key);
  return out;
}

/** The engine's own settings, for our patch of @tilawa/core. */
export function engineValues(values: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of PARAMS) if (/^(checker|fuzzy|tracker)\./.test(p.key) && p.key in values) out[p.key] = tunedFrom(values, p.key);
  return out;
}

const saved = readTune();
/** This load's value of a setting (the default off the test bench). */
export const tuned = (key: string): number => tunedFrom(saved, key);

// Before @tilawa/core loads (this module is main.ts's first import): the engine reads its settings once, then.
if (TUNABLE) (globalThis as { __tilawaTune?: Record<string, number> }).__tilawaTune = engineValues(saved);
