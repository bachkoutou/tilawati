import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource/amiri-quran/arabic-400.css";
import "./arabic-font.css";
import "./site.css";
import { ayahsRecited, type CheckerEvent, type EngineEvent, type MemorizationPassage, type PositionEvent, type TilawaSession, type WordRef } from "@tilawa/core";
// The engine (and onnxruntime-web, most of the JavaScript) loads when the user presses Start.
import type { LoadProgress, Microphone, Tilawa } from "@tilawa/core/web";
import { createExample, createMushafExample } from "./example";
import { createField, type Field } from "./field";
import { createMushaf, type Mushaf } from "./mushaf";
import { AR, t } from "./i18n";
import { EXPLAIN, isShown } from "./lib/explain";
import { ayahKey, displayIndex, indexQuran, surahList, type QuranText, type QuranVerse } from "./lib/quran-words";
import { prepareMic } from "./lib/mic";
import { cleanupOldClient } from "./migrate";
// Tilawati additions: beep on mistakes, screen kept awake while listening, pocket mode.
import { beep } from "../feedback/beep";
import { enterPocket, type Pocket } from "../pocket";
import { loadSettings, saveSettings } from "../settings";
import { keepAwake, type Awake } from "../wakelock";
import { applySitting, getSession, loadSessions, newSession, putSession, ayahRuns, type SessionRecord } from "../sessions";
import { renderSessions, sessionTitle, type SessionsDeps } from "../sessions-ui";
import { offerInstall } from "../install";

// ---------------------------------------------------------------------------------------------------------------
// Setup

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Tilawati: the model and runtime come from tilawa.dev itself (sha256-checked, then cached on the device). */
const ASSET_BASE = new URL(import.meta.env.VITE_TILAWA_ASSET_BASE ?? "https://tilawa.dev/v2/", location.href).href;
const params = new URLSearchParams(location.search);
// Not in the UI: lets tests and developers pin a tier (?tier=lite).
const TIER = params.get("tier") === "lite" || params.get("tier") === "full" ? (params.get("tier") as "lite" | "full") : "auto";

void cleanupOldClient().then((r) => {
  if (r.databases.length || r.caches.length || r.serviceWorkers)
    console.info("tilawa: removed data from the previous demo", r);
});

type View = "idle" | "loading" | "load-error" | "mic-pending" | "mic-error" | "listening" | "stopped";
const VIEWS: View[] = ["idle", "loading", "load-error", "mic-pending", "mic-error", "listening", "stopped"];

// The stage behind the demo (an open mushaf; the field with ?hero=field or without WebGL2), and the example recitation that
// plays on it until a take starts.
let field: Pick<Field, "index" | "survey" | "search" | "lock" | "progress" | "lit"> | null = null;
let mushaf: Mushaf | null = null;
let example: { start(): void; stop(): void } | null = null;
if (params.get("hero") !== "field") {
  document.body.classList.add("hero-mushaf");
  void createMushaf($("stage")).then((m) => {
    field = mushaf = m;
    if (params.has("debug")) Object.assign(window, { tilawatiMushaf: m, tilawatiShow: show }); // Tilawati: for checking by hand
    const ex = (example = createMushafExample(m, { status: $("example-status"), note: $("example-note") }));
    // Turning pages by hand: the example steps aside, and every page gets its text.
    m.onUser = () => {
      if (document.body.dataset.view === "idle") ex.pause();
      void loadQuran().then((q) => m.setText(q), () => {});
    };
    syncStage((document.body.dataset.view as View | undefined) ?? "idle");
  }, (e) => {
    // No WebGL2: the field instead.
    console.warn("mushaf unavailable:", e);
    document.body.classList.remove("hero-mushaf");
    showField();
  });
} else showField();

function showField() {
  void createField($<HTMLCanvasElement>("field"), $("field-tip")).then((f) => {
    field = f;
    example = createExample(f, { layer: $("example"), verse: $("example-verse"), status: $("example-status"), note: $("example-note") });
    syncStage((document.body.dataset.view as View | undefined) ?? "idle");
  }, console.error);
}

function syncStage(view: View) {
  mushaf?.reading(view === "listening");
  // Tilawati: with a saved session, the start screen opens on it instead of the example.
  if (view === "idle" && previewSession()) return;
  if (view === "idle") return example?.start();
  example?.stop();
  if (view === "loading") field?.progress(0);
  else if (view === "listening") field?.search([]);
  else if (view !== "stopped") field?.survey(); // stop() lights where the take went
}

function show(view: View) {
  syncStage(view);
  for (const v of VIEWS) $(`view-${v}`).hidden = v !== view;
  $("recitation").hidden = view !== "listening" && view !== "stopped";
  document.body.dataset.view = view;
  const passage = $<HTMLButtonElement>("btn-passage");
  passage.disabled = view === "loading" || view === "mic-pending" || view === "listening";
}

function setStatus(text: string) {
  $("status").textContent = text;
}

// ---------------------------------------------------------------------------------------------------------------
// Loading: the Quran display text and the engine

let quranPromise: Promise<QuranText> | null = null;
function loadQuran(): Promise<QuranText> {
  quranPromise ??= fetch("/quran.json")
    .then((r) => {
      if (!r.ok) throw new Error(`${r.status} fetching the Quran text`);
      return r.json() as Promise<QuranVerse[]>;
    })
    .then(indexQuran);
  quranPromise.catch(() => (quranPromise = null));
  return quranPromise;
}

let tilawaPromise: Promise<Tilawa> | null = null;
let loadAbort: AbortController | null = null;

const STAGE_WEIGHT = { model: 0.75, reference: 0.2, warmup: 0.05 } as const;

let ortVersion = "";

function loadTilawa(): Promise<Tilawa> {
  if (tilawaPromise) return tilawaPromise;
  const abort = (loadAbort = new AbortController());
  const done = { model: 0, reference: 0, warmup: 0 };
  let cached = true;
  tilawaPromise = Promise.all([import("@tilawa/core/web"), import("onnxruntime-web/all")]).then(([web, ort]) => {
    ortVersion = ort.env.versions?.web ?? "";
    return web.createTilawa({
      assetBase: ASSET_BASE,
      tier: TIER,
      signal: abort.signal,
      onProgress: (p: LoadProgress) => {
        done[p.stage] = p.fraction;
        if (!p.fromCache && p.stage !== "warmup" && p.fraction < 1) cached = false;
        const overall = Object.entries(done).reduce((n, [k, f]) => n + f * STAGE_WEIGHT[k as keyof typeof done], 0);
        const pct = Math.floor(overall * 100);
        $("progress").style.setProperty("--progress", String(overall));
        field?.progress(overall);
        $("progress-track").setAttribute("aria-valuenow", String(pct));
        $("progress-label").textContent = `${pct}%`;
        $("loading-detail").textContent = cached
          ? t("Loading from this device.", "جارٍ التحميل من جهازك.")
          : p.stage === "warmup"
            ? t("Almost there.", "اقتربنا.")
            : t("Downloading once. Next time Tilawa starts straight away, even offline.", "تنزيل لمرة واحدة. في المرة القادمة يبدأ تلاوة فورًا، حتى بدون إنترنت.");
      },
    });
  });
  tilawaPromise.then(renderTech, () => (tilawaPromise = null));
  return tilawaPromise;
}

function renderTech(t: Tilawa) {
  const backend = t.model.backend;
  const runsOn = backend.includes("webgpu") ? "WebGPU (your graphics chip)" : "WebAssembly (WASM, your processor)";
  const rows: [string, string][] = [
    ["Runs on", runsOn],
    ["Model", `${t.model.id}@${t.model.version} (${t.model.tier} tier)`],
    ["Engine", `@tilawa/core ${t.capabilities.sdkVersion ?? ""}, onnxruntime-web ${ortVersion}`],
    ["Reference", t.capabilities.referenceVersion],
    ["Cross-origin isolated", globalThis.crossOriginIsolated ? "yes" : "no"],
    ["Assets", ASSET_BASE],
  ];
  if (t.model.fallbacks.length) rows.splice(1, 0, ["Skipped", t.model.fallbacks.join("; ")]);
  const dl = $("tech-list");
  dl.replaceChildren(
    ...rows.flatMap(([k, v]) => {
      const dt = document.createElement("dt");
      dt.textContent = k;
      const dd = document.createElement("dd");
      dd.textContent = v;
      return [dt, dd];
    }),
  );
  dl.dataset.backend = backend;
  setStatus(`${AR ? "على جهازك" : "On-device"}${backend.includes("webgpu") ? " · WebGPU" : ""}`);
}

// ---------------------------------------------------------------------------------------------------------------
// A take: one session, one microphone

interface Take {
  session: TilawaSession;
  mic: Microphone | null;
  events: EngineEvent[];
  view: RecitationView;
  /** The beep's AudioContext, resumed inside the Start tap so iOS lets it play. */
  audio: AudioContext | null;
  awake: Awake | null;
  pocket: Pocket | null;
  passage: MemorizationPassage | null;
  /** Tilawati: the session as it was when this sitting began (see applySitting), and when the sitting began. */
  base: SessionRecord;
  startedAt: number;
  saveTimer: number;
}

let take: Take | null = null;
/** Tilawati: the session last recited (▶ after Stop continues it), and the last start, for the retry buttons. */
let activeSessionId: string | null = null;
let lastStart: { passage?: MemorizationPassage; sessionId: string | null } = { sessionId: null };
let starting = false;

async function start(passage?: MemorizationPassage, ready?: Ready, sessionId: string | null = null) {
  if (starting || take) {
    ready?.prepared?.release();
    return;
  }
  starting = true;
  lastStart = { passage, sessionId };
  // Before any await: keeps the tap's user gesture for iOS audio (listen() takes ownership).
  let prepared = ready ? ready.prepared : prepareMic();
  // Tilawati: the beep's own context, also resumed inside the tap. Not the microphone's: listen() closes that one
  // on stop *before* the session's final events, so mistakes confirmed at the end would beep into a closed context.
  const audio = ready ? ready.audio : beepContext();
  try {
    show("loading");
    const [tilawa, quran] = await Promise.all([loadTilawa(), loadQuran()]);
    mushaf?.setText(quran);
    // Tilawati: a new session, or the one being resumed: its earlier mistakes in a softer red, and the page where
    // the reciter stopped.
    const base = (sessionId && getSession(sessionId)) || newSession(Date.now());
    activeSessionId = base.id;
    mushaf?.past(base.mistakes.map((m) => `${m.surah}:${m.ayah}:${displayIndex(m.surah, m.ayah, m.word)}`));
    if (base.last) void mushaf?.lock(mushaf.index(base.last.surah, base.last.ayah));
    show("mic-pending");
    const session = passage
      ? tilawa.startMemorization(passage, { confirm: { after: "next-word" } })
      : tilawa.startFreeRecitation({ confirm: { after: "next-word" } });
    const current: Take = { session, mic: null, events: [], view: new RecitationView(quran, passage ?? null), audio, awake: null, pocket: null, passage: passage ?? null, base, startedAt: 0, saveTimer: 0 };
    session.subscribe((e) => {
      current.events.push(e);
      current.view.handle(e);
    });
    try {
      const mic = prepared ? { onLevel: meter, prepared } : { onLevel: meter };
      prepared = null;
      current.mic = await tilawa.listen(session, mic);
    } catch (e) {
      session.dispose();
      showMicError(e);
      return;
    }
    take = current;
    current.startedAt = performance.now();
    current.saveTimer = window.setInterval(() => saveTake(current), 20_000);
    // iOS stops the microphone when the screen auto-locks: keep it awake for the whole take.
    current.awake = keepAwake();
    show("listening");
  } catch (e) {
    prepared?.release();
    if (e instanceof Error && e.name === "AbortError") return show("idle");
    console.error(e);
    $("load-error-detail").textContent = e instanceof Error ? e.message : String(e);
    show("load-error");
  } finally {
    starting = false;
  }
}

/** Tilawati: what start() prepares inside the tap, when the tap had to await something first (replay). */
interface Ready {
  prepared: ReturnType<typeof prepareMic>;
  audio: AudioContext | null;
}

/** Tilawati: start the same take over, from a clean page. */
async function replay() {
  const t = take;
  if (!t || starting) return;
  // Inside the tap, before stop() awaits: iOS only opens audio during the gesture.
  const ready: Ready = { prepared: prepareMic(), audio: beepContext() };
  await stop(true);
  await start(t.passage ?? undefined, ready, t.base.id);
}

/** Tilawati: saves the sitting so far into its session. Nothing is saved until something has been recited. */
function saveTake(t: Take) {
  const sitting = {
    ayahs: ayahsRecited(t.events),
    mistakes: t.session.mistakes().filter(isShown),
    last: t.view.last,
    seconds: (performance.now() - t.startedAt) / 1000,
  };
  if (!sitting.ayahs.length && !sitting.mistakes.length && !getSession(t.base.id)) return;
  putSession(applySitting(t.base, sitting, Date.now()));
}

async function stop(quiet = false) {
  const t = take;
  if (!t) return;
  $<HTMLButtonElement>("btn-stop").disabled = true;
  try {
    await t.mic?.stop(); // ends the session: its final events arrive through subscribe
  } catch (e) {
    console.error(e);
  }
  take = null;
  clearInterval(t.saveTimer);
  saveTake(t);
  t.pocket?.exit();
  t.awake?.release();
  $<HTMLButtonElement>("btn-stop").disabled = false;
  const mistakes = t.session.mistakes().filter(isShown);
  $("summary").textContent = summary(t.view.quran, ayahsRecited(t.events), mistakes.length);
  t.session.dispose();
  meter(-100);
  if (quiet) return; // replay: start() follows at once
  show("stopped");
  field?.lit(ayahsRecited(t.events).map((a) => field!.index(a.surah, a.ayah)));
}

function summary(quran: QuranText, recited: { surah: number; ayah: number }[], mistakes: number): string {
  if (!recited.length)
    return t("Tilawa didn't find your place this time. Try a little longer, a little louder, or closer to the microphone.", "لم يتعرّف تلاوة على موضعك هذه المرة. جرّب قراءة أطول، أو بصوت أعلى، أو اقترب من الميكروفون.");
  const runs: string[] = [];
  let i = 0;
  while (i < recited.length) {
    const first = recited[i];
    let last = first;
    while (i + 1 < recited.length && recited[i + 1].surah === first.surah && recited[i + 1].ayah === last.ayah + 1) last = recited[++i];
    i++;
    const name = surahLabel(quran.get(ayahKey(first.surah, first.ayah)), first.surah);
    runs.push(`${name} ${first.surah}:${first.ayah}${last.ayah !== first.ayah ? `–${last.ayah}` : ""}`);
  }
  if (AR) {
    const notes = mistakes === 0 ? "لا شيء يحتاج مراجعة." : mistakes === 1 ? "كلمة واحدة تستحق المراجعة." : mistakes === 2 ? "كلمتان تستحقان المراجعة." : `${mistakes} ${mistakes <= 10 ? "كلمات" : "كلمة"} تستحق المراجعة.`;
    return `قرأتَ ${runs.join("، ")}. ${notes}`;
  }
  const notes = mistakes === 0 ? "Nothing to look at again." : mistakes === 1 ? "One word is worth a second look." : `${mistakes} words are worth a second look.`;
  return `You recited ${runs.join(", ")}. ${notes}`;
}

/** A surah's name in the page's language (the Arabic name drops the leading "سورة"). */
function surahLabel(ayah: { surahName: string; surahNameEn: string } | undefined, surah: number): string {
  if (!ayah) return t(`Surah ${surah}`, `سورة ${surah}`);
  return AR ? ayah.surahName.replace(/^\S+\s/, "") : ayah.surahNameEn;
}

const MIC_HELP_AR = {
  denied: ["الميكروفون محجوب.", "يحتاج تلاوة الميكروفون ليسمعك. اسمح به من الأيقونة بجانب شريط العنوان (أو من إعدادات الموقع في متصفحك)، ثم حاول مرة أخرى. على الآيفون: الإعدادات › Safari › الميكروفون."],
  unavailable: ["لم نجد ميكروفونًا.", "وصّل ميكروفونًا، أو أغلق التطبيقات التي قد تستخدمه، ثم حاول مرة أخرى."],
  "insecure-context": ["هذه الصفحة لا تستطيع استخدام الميكروفون.", "المتصفحات تسمح بالميكروفون في الصفحات الآمنة (https) فقط. افتح https://tilawa.dev مباشرة."],
} as const;

const MIC_HELP = {
  denied: [
    "Microphone access is blocked.",
    "Tilawa needs the microphone to hear you. Allow it from the icon beside the address bar (or in your browser's site settings), then try again. On iPhone: Settings › Safari › Microphone.",
  ],
  unavailable: [
    "No microphone found.",
    "Connect a microphone, or close other apps that might be using it, then try again.",
  ],
  "insecure-context": [
    "This page can't use the microphone.",
    "Browsers only allow the microphone on secure (https) pages. Open https://tilawa.dev directly.",
  ],
} as const;

function showMicError(e: unknown) {
  const reason = (e as { reason?: keyof typeof MIC_HELP }).reason;
  const [title, detail] = (AR ? MIC_HELP_AR : MIC_HELP)[reason && reason in MIC_HELP ? reason : "unavailable"];
  $("mic-error-title").textContent = title;
  $("mic-error-detail").textContent = detail;
  show("mic-error");
}

// The voice level, 0 to 1, on the page: the bars by the place and the live microphone both follow it.
function meter(db: number) {
  document.documentElement.style.setProperty("--level", String(Math.max(0, Math.min(1, (db + 60) / 50))));
}

// ---------------------------------------------------------------------------------------------------------------
// The recitation display: the current ayah, the current word, and confirmed notes

class RecitationView {
  private shown: string | null = null;
  private lastState = "";
  private spans: HTMLSpanElement[] = [];
  private readonly marks = new Map<string, CheckerEvent>();
  private readonly ayah = $("ayah");
  /** Tilawati: the last word Tilawa locked on, where a resumed session picks up. */
  last: WordRef | null = null;
  readonly quran: QuranText;

  constructor(quran: QuranText, passage: MemorizationPassage | null) {
    this.quran = quran;
    this.ayah.replaceChildren();
    delete this.ayah.dataset.ref;
    delete this.ayah.dataset.word;
    $("notes").replaceChildren();
    $("notes-wrap").hidden = true;
    $("place").textContent = passage ? `${this.surahName(passage.surah)} ${passage.surah}:${passage.fromAyah}–${passage.toAyah}` : t("Listening", "جارٍ الاستماع");
    $("hint").textContent = passage ? t("Begin the passage when you're ready.", "ابدأ المقطع متى شئت.") : t("Recite a few words. Tilawa will find your place.", "اقرأ بضع كلمات، وسيعرف تلاوة موضعك.");
    $("hint").hidden = false;
    $("live-title").textContent = t("Listening", "جارٍ الاستماع");
  }

  handle(e: EngineEvent) {
    if (e.type === "position") this.position(e);
    else if (e.type === "checker") this.checker(e);
  }

  private surahName(surah: number) {
    return surahLabel(this.quran.get(ayahKey(surah, 1)), surah);
  }

  private position(e: PositionEvent) {
    if (e.state !== this.lastState) debugLog(`position ${(this.lastState = e.state)}`);
    const top = e.observed[0];
    if (e.state === "lost") $("hint").textContent = t("Lost your place. Keep reciting and Tilawa will find it again.", "ضاع الموضع. واصل القراءة وسيجده تلاوة من جديد.");
    else if (e.state === "acquiring" && !this.shown) $("hint").textContent = t("Finding your place…", "جارٍ تحديد موضعك…");
    if (e.state === "ambiguous") {
      $("hint").hidden = false;
      $("hint").textContent = t("A few places match. Keep going.", "أكثر من موضع يطابق. واصل القراءة.");
    }
    // Only a locked position moves the display: ambiguous candidates would flicker between ayahs.
    // The field shows them instead: every candidate flashes where it is in the Quran.
    const locked = !!top && e.state === "locked";
    // Said only when it changes: the badge is a live region.
    const live = locked ? t("Following you", "يتابعك") : t("Listening", "جارٍ الاستماع");
    if ($("live-title").textContent !== live) $("live-title").textContent = live;
    // Coming out of a search, the words appear as marks first, then resolve into text (as the field fades).
    if (locked && (!this.shown || this.ayah.classList.contains("adrift"))) {
      this.ayah.classList.add("forming");
      setTimeout(() => this.ayah.classList.replace("forming", "resolving"), 450);
      setTimeout(() => this.ayah.classList.remove("resolving"), 1600);
    }
    this.ayah.classList.toggle("adrift", !locked);
    if (!top || !locked) return void field?.search(e.observed.map((o) => field!.index(o.word.surah, o.word.ayah)));
    field?.lock(field.index(top.word.surah, top.word.ayah));
    $("hint").hidden = true;
    this.last = top.word;
    this.showWord(top.word);
  }

  private showWord(w: WordRef) {
    const key = ayahKey(w.surah, w.ayah);
    const ayah = this.quran.get(key);
    if (!ayah) return;
    if (this.shown !== key) {
      this.shown = key;
      this.spans = ayah.words.map((text, i) => {
        const span = document.createElement("span");
        span.className = "word";
        span.textContent = text;
        span.dataset.index = String(i);
        span.style.setProperty("--i", String(i));
        return span;
      });
      this.ayah.replaceChildren(...this.spans.flatMap((s, i) => (i ? [document.createTextNode(" "), s] : [s])));
      // Long ayahs are set smaller so most of the ayah stays on screen.
      this.ayah.dataset.len = ayah.words.length > 30 ? "l" : ayah.words.length > 12 ? "m" : "s";
      const marker = document.createElement("span");
      marker.className = "ayah-number";
      marker.textContent = `\u06DD${toArabicDigits(w.ayah)}`;
      this.ayah.append(marker);
      this.ayah.dataset.ref = key;
      $("place").textContent = `${surahLabel(ayah, ayah.surah)} ${key}`;
      for (const m of this.marks.values()) this.applyMark(m);
    }
    const at = displayIndex(w.surah, w.ayah, w.word);
    // Keep the current word in view when the ayah is taller than the stage.
    const now = this.spans[at], wrap = this.ayah.parentElement!;
    if (now && wrap.scrollHeight > wrap.clientHeight)
      wrap.scrollTo({ top: now.offsetTop - wrap.clientHeight / 2 + now.offsetHeight / 2, behavior: "smooth" });
    this.spans.forEach((s, i) => {
      s.classList.toggle("said", i < at);
      s.classList.toggle("current", i === at);
    });
    this.ayah.dataset.word = String(w.word);
    mushaf?.follow(w.surah, w.ayah, at);
  }

  // Tilawati: live. A word turns red as soon as a mistake is *suspected* (omissions are only confirmed two ayahs
  // later or at the end), with one beep; a self-correction (resolved) or an unclear call (uncertain) takes it back.
  // Confirmed mistakes are listed under the mushaf.
  private readonly beeped = new Set<string>();
  private checker(e: CheckerEvent) {
    debugLog(`checker ${e.state} ${e.errorClass} ${e.location.surah}:${e.location.ayah}:${e.location.word + 1}`);
    if (!isShown(e)) return;
    if (e.state === "suspected" || e.state === "confirmed") {
      const prev = this.marks.get(e.id);
      if (prev && prev.location.word !== e.location.word) this.unmark(prev);
      this.marks.set(e.id, e);
      this.applyMark(e);
      if (!this.beeped.has(e.id)) {
        this.beeped.add(e.id);
        mistakeBeep();
      }
      if (e.state === "confirmed") this.addNote(e);
    } else if ((e.state === "resolved" || e.state === "uncertain") && this.marks.has(e.id)) {
      this.unmark(this.marks.get(e.id)!);
      this.marks.delete(e.id);
      document.querySelector(`[data-note="${CSS.escape(e.id)}"]`)?.remove();
      $("notes-wrap").hidden = !$("notes").childElementCount;
    }
  }

  private unmark(e: CheckerEvent) {
    const { surah, ayah, word } = e.location;
    // Another open mistake on the same word keeps it red.
    for (const [id, m] of this.marks)
      if (id !== e.id && m.location.surah === surah && m.location.ayah === ayah && m.location.word === word) return;
    this.spanFor(e.location)?.classList.remove("mark");
    mushaf?.mark(surah, ayah, displayIndex(surah, ayah, word), false);
  }

  private spanFor(w: WordRef): HTMLSpanElement | undefined {
    if (this.shown !== ayahKey(w.surah, w.ayah)) return undefined;
    return this.spans[displayIndex(w.surah, w.ayah, w.word)];
  }

  private applyMark(e: CheckerEvent) {
    const { surah, ayah, word } = e.location;
    if (isShown(e)) mushaf?.mark(surah, ayah, displayIndex(surah, ayah, word), true);
    const span = this.spanFor(e.location);
    if (!span || !isShown(e)) return;
    span.classList.add("mark");
    span.dataset.mark = e.errorClass;
    span.title = EXPLAIN[e.errorClass].text;
  }

  private addNote(e: CheckerEvent & { errorClass: keyof typeof EXPLAIN }) {
    const { surah, ayah, word } = e.location;
    const li = document.createElement("li");
    li.className = "note";
    li.dataset.note = e.id;
    li.dataset.class = e.errorClass;
    const head = document.createElement("span");
    head.className = "note-head";
    head.textContent = `${EXPLAIN[e.errorClass].label} · ${surah}:${ayah}`;
    const text = this.quran.get(ayahKey(surah, ayah))?.words[displayIndex(surah, ayah, word)];
    if (text) {
      const ar = document.createElement("span");
      ar.className = "note-word";
      ar.lang = "ar";
      ar.dir = "rtl";
      ar.textContent = text;
      head.append(" ", ar);
    }
    const body = document.createElement("span");
    body.className = "note-text";
    body.textContent = EXPLAIN[e.errorClass].text;
    li.append(head, body);
    $("notes").append(li);
    $("notes-wrap").hidden = false;
  }
}

const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

// ---------------------------------------------------------------------------------------------------------------
// Declared passage picker

async function fillPassagePicker() {
  const select = $<HTMLSelectElement>("passage-surah");
  if (select.dataset.ready) return;
  try {
    const list = surahList(await loadQuran());
    select.replaceChildren(
      ...list.map((s) => {
        const o = document.createElement("option");
        o.value = String(s.surah);
        o.textContent = `${s.surah}. ${AR ? s.name.replace(/^\S+\s/, "") : s.nameEn}`;
        o.dataset.ayahs = String(s.ayahs);
        return o;
      }),
    );
    select.dataset.ready = "1";
    syncRange();
  } catch {
    select.firstElementChild!.textContent = t("Couldn't load the surah list", "تعذّر تحميل قائمة السور");
  }
}

function syncRange() {
  const select = $<HTMLSelectElement>("passage-surah");
  const max = Number(select.selectedOptions[0]?.dataset.ayahs ?? 286);
  const from = $<HTMLInputElement>("passage-from");
  const to = $<HTMLInputElement>("passage-to");
  from.max = to.max = String(max);
  if (Number(from.value) > max) from.value = "1";
  if (Number(to.value) > max || Number(to.value) < Number(from.value)) to.value = String(Math.min(max, Number(from.value) + 6));
}

$("passage").addEventListener("toggle", () => {
  if (($("passage") as HTMLDetailsElement).open) void fillPassagePicker();
});
$("passage-surah").addEventListener("change", syncRange);
$("passage-from").addEventListener("change", syncRange);
$<HTMLFormElement>("passage-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const surah = Number($<HTMLSelectElement>("passage-surah").value);
  const fromAyah = Number($<HTMLInputElement>("passage-from").value);
  const toAyah = Number($<HTMLInputElement>("passage-to").value);
  if (!surah || !fromAyah || toAyah < fromAyah) return;
  void start({ surah, fromAyah, toAyah }, undefined, null);
});

// ---------------------------------------------------------------------------------------------------------------
// Buttons

$("btn-start").addEventListener("click", () => void start(undefined, undefined, null));
$("btn-again").addEventListener("click", () => void start(undefined, undefined, activeSessionId));
$("btn-retry-load").addEventListener("click", () => void start(lastStart.passage, undefined, lastStart.sessionId));
$("btn-retry-mic").addEventListener("click", () => void start(lastStart.passage, undefined, lastStart.sessionId));
$("btn-stop").addEventListener("click", () => void stop());
$("btn-replay").addEventListener("click", () => void replay());
$("btn-cancel").addEventListener("click", () => loadAbort?.abort());
window.addEventListener("pagehide", () => {
  if (take) saveTake(take);
  void take?.mic?.stop();
});
// Tilawati: iOS may kill the app once it's in the background: save the sitting on the way out.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && take) saveTake(take);
});

// ---------------------------------------------------------------------------------------------------------------
// Tilawati: beep and pocket mode

const settings = loadSettings();
$<HTMLInputElement>("beep-on").checked = settings.beepOn;
$<HTMLInputElement>("beep-volume").value = String(settings.volume);
$("beep-on").addEventListener("change", () => {
  settings.beepOn = $<HTMLInputElement>("beep-on").checked;
  saveSettings(settings);
});
$("beep-volume").addEventListener("change", () => {
  settings.volume = Number($<HTMLInputElement>("beep-volume").value);
  saveSettings(settings);
});

let beepCtx: AudioContext | null = null;
/** Call inside a tap: iOS only lets a context play if it was created or resumed in a user gesture. */
function beepContext(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  if (!beepCtx || beepCtx.state === "closed") beepCtx = new AudioContext();
  void beepCtx.resume().catch(() => {});
  return beepCtx;
}

function mistakeBeep() {
  const ctx = take?.audio ?? null;
  debugLog(`beep: ${settings.beepOn ? "on" : "off"}, context ${ctx?.state ?? "none"}`);
  if (settings.beepOn && ctx) beep(ctx, { volume: settings.volume });
}

// ?debug: a live log of checker events and beeps over the page, also kept in localStorage.
const DEBUG = params.has("debug");
const debugLines: string[] = DEBUG ? JSON.parse(localStorage.getItem("tilawati-debug") ?? "[]") : [];
let debugPanel: HTMLPreElement | null = null;
function debugLog(msg: string) {
  if (!DEBUG) return;
  debugLines.push(`${new Date().toLocaleTimeString("en-GB")} ${msg}`);
  if (debugLines.length > 300) debugLines.splice(0, debugLines.length - 300);
  localStorage.setItem("tilawati-debug", JSON.stringify(debugLines));
  if (!debugPanel) {
    debugPanel = document.createElement("pre");
    debugPanel.dir = "ltr";
    Object.assign(debugPanel.style, { position: "fixed", insetInline: "0", bottom: "0", maxHeight: "30vh", overflow: "auto", margin: "0", padding: "6px", font: "11px ui-monospace, monospace", background: "rgba(0,0,0,.85)", color: "#9f9", zIndex: "1000", whiteSpace: "pre-wrap" });
    debugPanel.addEventListener("dblclick", () => {
      debugLines.length = 0;
      localStorage.removeItem("tilawati-debug");
      debugPanel!.textContent = "";
    });
    document.body.append(debugPanel);
  }
  debugPanel.textContent = debugLines.slice().reverse().join("\n");
}
if (DEBUG) debugLog("debug on");

$("btn-test-beep").addEventListener("click", () => {
  const ctx = beepContext();
  if (ctx) beep(ctx, { volume: Number($<HTMLInputElement>("beep-volume").value) });
});

$("btn-pocket").addEventListener("click", () => {
  const t = take;
  if (!t || t.pocket) return;
  t.pocket = enterPocket(document.body, { onExit: () => (t.pocket = null) });
});

show("idle");

// ---------------------------------------------------------------------------------------------------------------
// Tilawati: sessions. Resume the latest from the start screen; the sessions page lists, resumes, renames, deletes.

function sessionsDeps(quran: QuranText): SessionsDeps {
  return {
    runLabel: (r) => `${surahLabel(quran.get(ayahKey(r.surah, r.from)), r.surah)} ${toArabicDigits(r.from)}${r.to !== r.from ? `–${toArabicDigits(r.to)}` : ""}`,
    wordText: (m) => quran.get(ayahKey(m.surah, m.ayah))?.words[displayIndex(m.surah, m.ayah, m.word)] ?? "",
    mistakeLabel: (c) => (EXPLAIN as Record<string, { label: string } | undefined>)[c]?.label ?? c,
    onResume: (id) => {
      closeSessions();
      void start(undefined, undefined, id);
    },
  };
}

/** The start screen's "continue" button, for the most recent session. */
function refreshResume() {
  const latest = loadSessions()[0];
  const btn = $<HTMLButtonElement>("btn-resume");
  btn.hidden = !latest;
  if (!latest) return;
  btn.dataset.id = latest.id;
  const runs = ayahRuns(latest.ayahs);
  const where = latest.last ? { surah: latest.last.surah, to: latest.last.ayah } : runs.at(-1) ?? null;
  $("resume-label").textContent = latest.name || (where ? `${surahName(where.surah)} ${toArabicDigits(where.to)}` : sessionTitle(latest));
}

/**
 * The start screen with a saved session: the mushaf opens where the latest one stopped, its ayahs in cobalt and its
 * mistakes in soft red, and "continue" is the main button. False (the example plays) without a session or a mushaf.
 */
function previewSession(): boolean {
  const latest = loadSessions()[0];
  document.body.classList.toggle("has-session", !!latest);
  if (!latest) mushaf?.past([]);
  if (!latest || !mushaf) return false;
  example?.stop();
  const m = mushaf;
  void loadQuran().then((q) => {
    if (document.body.dataset.view !== "idle") return;
    m.setText(q);
    m.past(latest.mistakes.map((x) => `${x.surah}:${x.ayah}:${displayIndex(x.surah, x.ayah, x.word)}`));
    const here = latest.last ?? (() => { const [s, a] = (latest.ayahs.at(-1) ?? "1:1").split(":").map(Number); return { surah: s, ayah: a }; })();
    const first = m.index(here.surah, here.ayah);
    m.lit([first, ...latest.ayahs.map((k) => { const [s, a] = k.split(":").map(Number); return m.index(s, a); }).filter((i) => i !== first)]);
  }, () => {});
  return true;
}

let surahNames: string[] = [];
const surahName = (surah: number) => surahNames[surah - 1] ?? `سورة ${toArabicDigits(surah)}`;

function openSessions() {
  $("sessions-page").hidden = false;
  document.body.classList.add("sessions-open");
  void loadQuran().then((q) => renderSessions($("sessions-list"), sessionsDeps(q)), console.error);
}
function closeSessions() {
  if ($("sessions-page").hidden) return;
  $("sessions-page").hidden = true;
  document.body.classList.remove("sessions-open");
  refreshResume();
  if (document.body.dataset.view === "idle") syncStage("idle");
}

$("btn-resume").addEventListener("click", (e) => {
  const id = (e.currentTarget as HTMLElement).dataset.id;
  if (id) void start(undefined, undefined, id);
});
$("btn-sessions-stopped").addEventListener("click", openSessions);
$("btn-sessions-close").addEventListener("click", closeSessions);
$("btn-new-session").addEventListener("click", () => {
  closeSessions();
  void start(undefined, undefined, null);
});
refreshResume();
void loadQuran().then((q) => {
  surahNames = surahList(q).map((s) => (AR ? s.name.replace(/^\S+\s/, "") : s.nameEn));
  refreshResume();
}, () => {});

// Tilawati: invite to add the app to the home screen (iOS: the steps; Android: the browser's prompt).
offerInstall();

// ---------------------------------------------------------------------------------------------------------------
// Tilawati: the app bar. Home, a new session, all sessions, settings. Hidden while reciting (focus mode).

function openSettings() {
  closeSessions();
  $("settings-page").hidden = false;
  document.body.classList.add("sessions-open");
}
function closeSettings() {
  $("settings-page").hidden = true;
  if ($("sessions-page").hidden) document.body.classList.remove("sessions-open");
}

/** Home: the start screen, with whatever page is open closed. Never interrupts a recitation. */
function goHome() {
  closeSettings();
  closeSessions();
  const view = document.body.dataset.view as View | undefined;
  if (view === "stopped" || view === "mic-error" || view === "load-error") show("idle");
  scrollTo({ top: 0, behavior: "smooth" });
}

$("nav-home").addEventListener("click", goHome);
$("nav-new").addEventListener("click", () => {
  closeSettings();
  closeSessions();
  void start(undefined, undefined, null); // inside the tap: iOS opens the microphone
});
$("nav-sessions").addEventListener("click", () => {
  closeSettings();
  openSessions();
});
$("nav-settings").addEventListener("click", openSettings);
$("btn-settings-close").addEventListener("click", closeSettings);
