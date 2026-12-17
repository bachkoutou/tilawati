// First: the test bench's sensitivity panel hands the engine its settings before @tilawa/core loads (src/tune.ts).
import { readTune, saveTune, tuned, TUNABLE } from "../tune";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import { NATIVE } from "../native";
import { wireBetaNote } from "../beta";
import { fetchJson } from "./lib/fetch-progress";
import "@fontsource/amiri-quran/arabic-400.css";
import "./arabic-font.css";
import "./site.css";
import { ayahsRecited, type CheckerEvent, type EngineEvent, type MemorizationPassage, type PositionEvent, type TilawaSession, type WordRef } from "@tilawa/core";
// The engine (and onnxruntime-web, most of the JavaScript) loads when the user presses Start.
import type { LoadProgress, Microphone, Tilawa } from "@tilawa/core/web";
import { createExample, createMushafExample } from "./example";
import { createField, type Field } from "./field";
import { createMushaf, type Mushaf } from "./mushaf";
import { createReader, type Reader } from "./reader";
import { playFrom, resumePlace } from "./browse";
import { createAutoHide } from "./auto-hide";
import { appQuranFont, chooseFont, fontFor, FONTS, pageFont, register as registerQuranFont, storedFont } from "../quran-font";
import { AR, LANG, t } from "./i18n";
import { EXPLAIN, isShown, ruleLabel } from "./lib/explain";
import { ayahKey, displayIndex, indexQuran, type QuranText, type QuranVerse } from "./lib/quran-words";
import { feedbackUrl, systemName } from "../feedback";
import { prepareMic } from "./lib/mic";
import { cleanupOldClient } from "./migrate";
// Tilawati additions: beep on mistakes, screen kept awake while listening, checking on or off.
import { beep } from "../feedback/beep";
import { bindCheckMenu, closeCheckMenu, heedsChecker } from "../check-menu";
import { loadSettings, saveSettings } from "../settings";
import { keepAwake, type Awake } from "../wakelock";
import { BeepGate } from "../beep-gate";
import { BASMALA, PlaceGuard } from "../place-guard";
import { DEFAULT_ASSET_BASE } from "../asset-base";
import { useModelFor } from "../warsh-model";
import { enterPocket, type Pocket } from "../pocket";
import { clearNotes, panelFor, readingMode, refreshNotes, setPaused, shownView, toggleNotes } from "../player";
import { buildIndex, renderIndex, type IndexEntry, type MushafIndex } from "../mushaf-index";
import { buildReport, clearReports, fullReport, loadReports, saveReport } from "../diagnostics";
import { decodeEarly, HarakatWatch, parseReference, type Reference } from "../harakat";
import { riwayahCheckWanted, RiwayahWatch, type Form } from "../riwayah-check";
import { MaddWatch, type MaddAyahs } from "../madd-check";
import { said } from "../readable";
import { passed, type At } from "../hifz";
import { MistakeLog } from "../mistake-log";
import { MistakeStop, type Place } from "../mistake-stop";
import { applySitting, backupName, clearMistakes, exportSessions, getSession, importSessions, loadSessions, newSession, putSession, type SavedMistake, type SessionRecord } from "../sessions";
import { renderSessions, type SessionsDeps } from "../sessions-ui";
import { renderTune } from "../tune-ui";
import { canInstall, offerInstall, showInstallSheet } from "../install";
import { openWelcome, shouldWelcome } from "../welcome";
import { applyHtmlTexts } from "../i18n-html";
import { isLang } from "../lang";
import { ayahNumber, chooseRiwayah, dataUrl, isRiwayah, KFGQPC, keepForOffline, markPage, RIWAYAH, shownAyah, WARSH } from "../riwayah";
import { ayahEnd } from "./mushaf/page";

// Tilawati: the page's own texts in the interface's language, before any code sets texts of its own.
applyHtmlTexts(LANG);
// Two mushafs: the chosen one's texts and font (src/riwayah.ts).
markPage(document);
wireBetaNote(document);
// Warsh or Qalun: all its files, once, when the page is idle, so the mushaf recites offline (riwayah.ts).
if (KFGQPC) (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 3000)))(() => void keepForOffline());
// The welcome on first open: what the app does and doesn't, and the mushaf (src/welcome.ts).
if (shouldWelcome()) openWelcome(document, { reload: () => location.reload() });

// ---------------------------------------------------------------------------------------------------------------
// Setup

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Tilawati: the model and runtime come from our copy of Tilawa's files (src/asset-base.ts; sha256-checked, then cached on the device). */
const ASSET_BASE = new URL(import.meta.env.VITE_TILAWA_ASSET_BASE ?? DEFAULT_ASSET_BASE, location.href).href;
const params = new URLSearchParams(location.search);
// Not in the UI: lets tests and developers pin a tier (?tier=lite).
const TIER = params.get("tier") === "lite" || params.get("tier") === "full" ? (params.get("tier") as "lite" | "full") : (["auto", "lite", "full"] as const)[tuned("app.tier")];
// Warsh listens with Riwayat's fine-tuned model (src/warsh-model.ts); ?model=tilawa keeps Tilawa's, to compare.
console.info("tilawa: full model", useModelFor(RIWAYAH, params.get("model")));

void cleanupOldClient().then((r) => {
  if (r.databases.length || r.caches.length || r.serviceWorkers)
    console.info("tilawa: removed data from the previous demo", r);
});

// Tilawati: works offline once loaded (src/sw.js keeps the app's files and Tilawa's runtime on the device). At once:
// the sooner it installs, the sooner the runtime is kept. The cleanup above leaves it alone (see isOld in
// migrate.ts). Only in the built app: in development it would serve stale files.
if (import.meta.env.PROD && !NATIVE && "serviceWorker" in navigator) void navigator.serviceWorker.register("/tilawati-sw.js").catch(console.error);

// Tilawati: "ready" is reading mode on the latest session, before ▶.
// "paused": the take ended by the player's main button, on the same screen and player (src/player.ts); ▶ continues it.
type View = "idle" | "ready" | "loading" | "load-error" | "mic-pending" | "mic-error" | "listening" | "paused";
const VIEWS: View[] = ["idle", "ready", "loading", "load-error", "mic-pending", "mic-error", "listening", "paused"];
/** The dock's panel for a view: paused keeps the listening player. */
const panelOf = (v: View) => (v === "paused" ? "listening" : v);

// The stage behind the demo (an open mushaf; the field with ?hero=field or without WebGL2), and the example recitation that
// plays on it until a take starts.
let field: Pick<Field, "index" | "survey" | "search" | "lock" | "progress" | "lit"> | null = null;
let mushaf: Mushaf | null = null;
/** The mushaf being made (a place chosen in the index before it's ready waits for it, review 2026-12-15). */
let mushafMade: Promise<Mushaf> | null = null;
let example: { start(): void; stop(): void } | null = null;
/** Experiment (the reader, 2026-12-14): the mushaf full screen, sliding page by page, light or dark, the app's bars
 * shown by a tap. `?book` shows the book instead. */
const READER = !params.has("book");
let reader: Reader | null = null;
/** Tilawati: the last take knew the reciter's place when it ended (a page ahead of the last word is still its page). */
let lastFound = true;
/** The theme to show: the setting, or the phone's when it is "auto". */
const darkTheme = (theme = loadSettings().theme) => theme === "dark" || (theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
function applyTheme() {
  const dark = darkTheme();
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  reader?.restyle(dark);
}
if (READER) {
  document.body.classList.add("reader-ui", "chrome-off");
  applyTheme();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
}
/**
 * The reader's messages hold one line in the page's top row (two would reach the first line of text): a long one
 * shrinks, down to 10px, rather than lose its end, where the word to go back to is (reviews, 2026-12-16).
 */
function fitHint() {
  const h = document.getElementById("hint");
  if (!READER || !h || h.hidden) return;
  let px = 13;
  h.style.fontSize = "";
  while (h.scrollWidth > h.clientWidth && px > 10) h.style.fontSize = `${(px -= 0.5)}px`;
}
if (READER) {
  const h = document.getElementById("hint");
  const fit = new MutationObserver(fitHint);
  if (h) fit.observe(h, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  fit.observe(document.body, { attributes: true, attributeFilter: ["class", "data-view"] }); // the bars shown or hidden: the dot comes and goes
  addEventListener("resize", fitHint);
  void document.fonts?.ready.then(fitHint); // measured in a fallback font, a message would outgrow its line (review 3)
  document.fonts?.addEventListener?.("loadingdone", fitHint);
}
/** A menu, sheet or popover open over the reader: the bars stay while it is. */
function menuOpen(): boolean {
  if (document.body.matches(".check-open, .index-open, .sessions-open")) return true;
  if (document.getElementById("notes-wrap")?.hidden === false) return true; // the notes being read (review)
  if (document.querySelector(".more-menu:not([hidden])")) return true;
  try { return !!document.querySelector(":popover-open"); } catch { return false; } // older Safari: no :popover-open
}
// While reciting, the bars hide by themselves 10 s after they were shown or touched (the user's request, 2026-12-15).
const autoHide = createAutoHide(10_000, () => READER && document.body.dataset.view === "listening", menuOpen, () => chrome(false));
/** The reader's bars: shown by a tap, hidden by the next one, by sliding the pages, once a recitation starts, and
 * 10 s after being shown while it goes on. */
function chrome(on: boolean) {
  if (!READER) return;
  document.body.classList.toggle("chrome-off", !on);
  if (on) autoHide.arm(); else autoHide.cancel();
}
if (READER) document.addEventListener("pointerdown", (e) => {
  // A touch on the bars or what opens from them: 10 s again.
  if (!document.body.classList.contains("chrome-off") && (e.target as Element | null)?.closest?.(".dock, .place-row, .tabbar, .notes-wrap, .check-menu, .more-menu")) autoHide.arm();
}, { capture: true, passive: true });
if (params.get("hero") !== "field") {
  document.body.classList.add("hero-mushaf");
  const made = READER ? createReader($("stage"), darkTheme()).then((r) => {
    reader = r;
    r.onTap = () => chrome(document.body.classList.contains("chrome-off"));
    r.wantText = () => void loadQuran().then((q) => r.setText(q), () => {}); // the sideways view's words
    return r as Mushaf;
  }) : createMushaf($("stage"));
  mushafMade = made;
  void made.then((m) => {
    field = mushaf = m;
    if (params.has("debug")) Object.assign(window, { tilawatiMushaf: m, tilawatiShow: show }); // Tilawati: for checking by hand
    example = createMushafExample(m, { status: $("example-status"), note: $("example-note") });
    // Turning pages by hand: every page gets its text. (The example no longer plays on the mushaf: the first launch
    // rests on al-Fatiha, 2026-12-13; pausing it would start it 15 s later.)
    m.onUser = () => { if (READER) chrome(false); void loadQuran().then((q) => m.setText(q), () => {}); };
    syncStage(realView);
    applyHifz();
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
    syncStage(realView);
    applyHifz();
  }, console.error);
}

/**
 * Tilawati: hifz mode (the player's eye button): while reciting, the page shows its frame and ayah numbers, and each
 * word appears as it is recited (see hifz.ts). Off, or outside a recitation, the page is whole.
 */
function applyHifz() {
  const view = shownView(realView, standIn); // while the paused screen stands in, the page stays whole
  const on = settings.hideWords && (view === "listening" || view === "mic-pending");
  mushaf?.hide(on);
  document.body.classList.toggle("hifz", on);
  $("btn-hifz").setAttribute("aria-pressed", String(settings.hideWords));
}

/** Tilawati: the first launch's al-Fatiha has been opened (once: see syncStage). */
let openedFirst = false;
/** Tilawati: ▶ after a pause is starting the next take (set by start() for that start only): nothing on screen moves. */
let continuing = false;
/** While continuing: the paused screen stands in for loading and the microphone's wait (STILL_MS at most). The page
 * (the stage) stays still for the whole start either way: only the panel changes when a start is slow. */
let standIn = false;
/** The view last asked for, behind what shownView shows while the paused screen stands in. */
let realView: View = "idle";
/** ▶ after a pause showing the paused screen this long at most: a slower start (a download, the microphone's prompt)
 * gets its own panel, with its progress and its Cancel. */
const STILL_MS = 1500;
let stillTimer = 0;

function syncStage(view: View) {
  // Tilawati: reading mode (one page, in focus) while reciting, and around it; ▶ after a pause keeps it throughout.
  mushaf?.reading(readingMode(view, continuing));
  if (view === "ready") {
    example?.stop();
    return previewSession();
  }
  if (view === "idle") {
    // Tilawati: the first launch opens on al-Fatiha, at rest (the user's request, 2026-12-13): the example recitation
    // no longer plays on another page, so starting doesn't turn the book back to page 1.
    if (mushaf) {
      $("example").hidden = true;
      mushaf.past([]);
      // al-Fatiha on the first showing only: a later return home (no sessions yet) keeps the page the reader turned to.
      if (!openedFirst) { openedFirst = true; mushaf.open(mushaf.index(1, 1)); }
      return;
    }
    return example?.start();
  }
  example?.stop();
  if (view === "loading") field?.progress(0);
  // Tilawati: a resumed take stays on its page (locked there) until Tilawa finds the reciter.
  else if (view === "listening") { if (!take?.view.stays) field?.search([]); }
  // ▶ after a pause: the page as the reciter left it, its lit ayahs and hifz words included (see mushaf.settle).
  else if (view === "mic-pending" && continuing && mushaf) mushaf.settle();
  else if (view !== "paused") field?.survey(); // stop() lights where the take went
}

function show(next: View) {
  realView = next;
  syncStage(next);
  render(next);
}

/** The screen for a view (panels, player, the body's view); the stage is syncStage's. */
function render(next: View) {
  // ▶ after a pause: loading and the microphone's wait keep the paused screen (see shownView), its buttons resting.
  const view = shownView(next, standIn);
  const resting = view !== next;
  for (const el of document.querySelectorAll<HTMLElement>("#recitation, .listen-actions, #notes-wrap")) el.inert = resting;
  for (const v of VIEWS) if (v === panelOf(v)) $(`view-${v}`).hidden = v !== panelFor(next, standIn);
  $("recitation").hidden = view !== "listening" && view !== "paused" && view !== "ready";
  if (view === "listening" || view === "paused") setPaused(document, view === "paused");
  // The reader: a recitation starts full screen; a pause brings the bars back (its player).
  if (view !== document.body.dataset.view) {
    if (view === "listening") chrome(false);
    else if (view === "paused" || view === "loading" || view === "mic-error" || view === "load-error") chrome(true);
  }
  document.body.dataset.view = view;
  closeCheckMenu(document);
  applyHifz();
  document.body.classList.toggle("has-session", loadSessions().length > 0);
  markTab();
}

function setStatus(text: string) {
  $("status").textContent = text;
}

// ---------------------------------------------------------------------------------------------------------------
// Loading: the Quran display text and the engine

let quranPromise: Promise<QuranText> | null = null;
function loadQuran(): Promise<QuranText> {
  quranPromise ??= fetch(dataUrl("/quran.json"))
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

/** Tilawati: whether the loaded engine keeps what the model heard (diagnostics, harakat warnings). */
let evidenceOn = false;
const evidenceWanted = () => settings.diagnostics || settings.harakat || riwayahWanted() || maddWanted();
/** Tilawati: a Warsh word read the Hafs way is a mistake; on the Hafs mushaf, a Hafs word read the Warsh way
 * (riwayah-check.ts's riwayahCheckWanted). */
const riwayahWanted = () => riwayahCheckWanted(RIWAYAH);
/** Tilawati: Warsh's madds timed (madd-check.ts; the test bench's setting). */
const maddWanted = () => WARSH && tuned("madd.on") === 1 && (settings.maddWarn || settings.diagnostics); // diagnostics: the report times them, shown or not
/** Tilawati: the orange warnings, as the checking menu switches them: Hafs's harakat, Warsh's madd timing (Qalun has
 * none). Checked when one is drawn, so turning them off mid-take hides the rest of the take's. */
const orangeOn = () => (WARSH ? settings.maddWarn : !KFGQPC && settings.harakat);

/** Tilawati: Riwayat's madd sites (madd-sites.json): leen before a hamza and munfasil, with each ayah's sounds. */
let maddSitesPromise: Promise<MaddAyahs> | null = null;
function loadMaddSites(): Promise<MaddAyahs> {
  maddSitesPromise ??= fetch(dataUrl("/madd-sites.json")).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((j: { ayahs: MaddAyahs }) => j.ayahs);
  maddSitesPromise.catch(() => (maddSitesPromise = null));
  return maddSitesPromise;
}

/** Tilawati: Riwayat's list of the words Hafs reads differently (hafs-forms.json), for the Warsh mushaf; for the Hafs
 * mushaf its mirror (warsh-forms.json: the Hafs way first, the Warsh way second). */
let hafsFormsPromise: Promise<Record<string, Form>> | null = null;
function loadHafsForms(): Promise<Record<string, Form>> {
  hafsFormsPromise ??= fetch(dataUrl(WARSH ? "/hafs-forms.json" : "/warsh-forms.json")).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((j: { words: Record<string, Form> }) => j.words);
  hafsFormsPromise.catch(() => (hafsFormsPromise = null));
  return hafsFormsPromise;
}

/** Tilawati: the sounds Tilawa expects for each word (phonemes.txt, built from its reference), for the harakat warnings. */
let referencePromise: Promise<Reference> | null = null;
function loadReference(): Promise<Reference> {
  referencePromise ??= fetch(dataUrl("/phonemes.txt")).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status))))).then(parseReference);
  referencePromise.catch(() => (referencePromise = null));
  return referencePromise;
}

function loadTilawa(): Promise<Tilawa> {
  // Tilawati: diagnostics turned on or off since the engine loaded: load it again (from the cache) the right way.
  // Not between two takes (replay, «+»): only from a fresh start, so the mic prepared in the tap doesn't wait.
  let disposed: Promise<unknown> = Promise.resolve();
  if (tilawaPromise && evidenceOn !== evidenceWanted() && !take && !switching) {
    const old = tilawaPromise;
    tilawaPromise = null;
    // The old engine is released before the new one loads.
    disposed = old.then((t) => t.dispose(), () => {}).catch(() => {});
  }
  if (tilawaPromise) return tilawaPromise;
  evidenceOn = evidenceWanted();
  const abort = (loadAbort = new AbortController());
  const done = { model: 0, reference: 0, warmup: 0 };
  let cached = true;
  const p: Promise<Tilawa> = Promise.all([import("@tilawa/core/web"), import("onnxruntime-web/all"), disposed]).then(([web, ort]) => {
    ortVersion = ort.env.versions?.web ?? "";
    // Warsh and Qalun: our reference (riwayat, tools/tilawati_files.py), every rule a draft; Hafs: Tilawa's own.
    // Its progress shows on the bar as the reference's; it is downloading unless it comes at once (kept on the device).
    const began = performance.now();
    const reference = KFGQPC
      ? fetchJson(dataUrl(`/reference-${RIWAYAH}.json`), {
          signal: abort.signal,
          onProgress: (f) => {
            if (f < 1 && performance.now() - began > 300) cached = false;
            shown({ stage: "reference", fraction: f, fromCache: cached } as LoadProgress);
          },
        })
      : Promise.resolve(undefined);
    return reference.then((ref) => { return web.createTilawa({
      ...(ref ? { reference: ref as never } : {}),
      assetBase: ASSET_BASE,
      tier: TIER,
      signal: abort.signal,
      recordEvidence: evidenceOn,
      onProgress: shown,
    }); });
    function shown(p: LoadProgress) {
        done[p.stage] = p.fraction;
        if (!p.fromCache && p.stage !== "warmup" && p.fraction < 1) cached = false;
        const overall = Object.entries(done).reduce((n, [k, f]) => n + f * STAGE_WEIGHT[k as keyof typeof done], 0);
        const pct = Math.floor(overall * 100);
        $("progress").style.setProperty("--progress", String(overall));
        field?.progress(overall);
        $("progress-track").setAttribute("aria-valuenow", String(pct));
        $("progress-label").textContent = `${pct}%`;
        $("loading-detail").textContent = cached
          ? t("Loading from this device.", "جارٍ التحميل من جهازك.", "Chargement depuis cet appareil.")
          : p.stage === "warmup"
            ? t("Almost there.", "اقتربنا.", "Presque prêt.")
            : t("Downloading once. Next time Tilawa starts straight away, even offline.", "تنزيل لمرة واحدة. في المرة القادمة يبدأ تلاوة فورًا، حتى بدون إنترنت.", "Un seul téléchargement. La prochaine fois, Tilawa démarre aussitôt, même hors ligne.");
    }
  });
  tilawaPromise = p;
  p.then(renderTech, () => { if (tilawaPromise === p) tilawaPromise = null; });
  return p;
}

function renderTech(tl: Tilawa) {
  const backend = tl.model.backend;
  const runsOn = backend.includes("webgpu")
    ? t("WebGPU (your graphics chip)", "WebGPU (معالج الرسوميات)", "WebGPU (votre puce graphique)")
    : t("WebAssembly (WASM, your processor)", "WebAssembly (WASM، معالجك)", "WebAssembly (WASM, votre processeur)");
  const rows: [string, string][] = [
    [t("Runs on", "يعمل على", "Fonctionne avec"), runsOn],
    [t("Model", "النموذج", "Modèle"), `${tl.model.id}@${tl.model.version} (${tl.model.tier})`],
    [t("Engine", "المحرّك", "Moteur"), `@tilawa/core ${tl.capabilities.sdkVersion ?? ""}, onnxruntime-web ${ortVersion}`],
    [t("Reference", "المرجع", "Référence"), tl.capabilities.referenceVersion],
    [t("Cross-origin isolated", "معزول عن المصادر الأخرى", "Isolé (cross-origin)"), globalThis.crossOriginIsolated ? t("yes", "نعم", "oui") : t("no", "لا", "non")],
  ];
  if (tl.model.fallbacks.length) rows.splice(1, 0, [t("Skipped", "تُخطّي", "Ignoré"), tl.model.fallbacks.join("; ")]);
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
  setStatus(`${t("On-device", "على جهازك", "Sur l'appareil")}${backend.includes("webgpu") ? " · WebGPU" : ""}`);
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
  /** Tilawati: when each shown mistake was first seen, by its place and kind. */
  seen: Map<string, number>;
  /** Tilawati: harakat warnings on: what follows the early layer through the take (see harakat.ts). */
  harakat: { watch: HarakatWatch; reference: Reference; carry: Parameters<typeof decodeEarly>[1] } | null;
  /** Tilawati: how much of the engine's evidence has been read (with diagnostics on, it is kept until the end). */
  evidenceSeen: number;
  /** Tilawati: the Warsh words read the Hafs way (see riwayah-check.ts). */
  riwayah: RiwayahWatch | null;
  /** Tilawati: Warsh's madds, timed (madd-check.ts). */
  madd: MaddWatch | null;
  /** Tilawati: how the microphone's sound came through (diagnostics' «mic:» line): to tell a deaf take from a lost one. */
  sound: Sound;
  /** Tilawati: diagnostics on: what the engine said during the take, for the report. */
  diag: { model: string; checker: string[]; places: string[]; last: string } | null;
}

let take: Take | null = null;

interface Sound {
  /** Level readings (50 a second), those above -50 dB, and the loudest. */
  levels: number;
  loud: number;
  maxDb: number;
  context: AudioContext | null;
  track: MediaStreamTrack | null;
  start: string;
  end: string;
}

function audioState(s: Sound, beepCtx: AudioContext | null): string {
  const c = s.context, k = s.track;
  if (!c) return `mic unprepared (opened by listen()), beep ${beepCtx?.state ?? "-"}`;
  return `mic ${c.state} ${c.sampleRate}Hz, track ${k ? `${k.readyState}${k.muted ? " muted" : ""}${k.enabled ? "" : " disabled"}` : "?"}, beep ${beepCtx?.state ?? "-"}`;
}
/** Tilawati: the session last recited (▶ after Stop continues it), and the last start, for the retry buttons. */
let activeSessionId: string | null = null;
let lastStart: { passage?: MemorizationPassage; sessionId: string | null; at?: number | null; afterPause?: boolean } = { sessionId: null };
let starting = false;

/** `at`: a place chosen in the index (mushaf order): the new session's page, held there until Tilawa finds the reciter. */
async function start(passage?: MemorizationPassage, ready?: Ready, sessionId: string | null = null, at: number | null = null, afterPause = false) {
  if (starting || take) {
    ready?.prepared?.release();
    closeLater(ready?.audio ?? null);
    return;
  }
  starting = true;
  disarmErase(); // an erase armed while paused doesn't carry into the take
  continuing = standIn = afterPause && !passage && !!sessionId;
  if (standIn) stillTimer = window.setTimeout(() => {
    if (!standIn) return;
    standIn = false;
    // Still loading or waiting for the microphone: its own panel now (progress, Cancel), the page left as it is.
    render(realView);
  }, STILL_MS);
  lastStart = { passage, sessionId, at, afterPause };
  // Before any await: keeps the tap's user gesture for iOS audio (listen() takes ownership).
  let prepared = ready ? ready.prepared : prepareMic();
  // Tilawati: the beep's own context, also resumed inside the tap. Not the microphone's: listen() closes that one
  // on stop *before* the session's final events, so mistakes confirmed at the end would beep into a closed context.
  const audio = ready ? ready.audio : beepContext();
  let owned = false; // the take owns `audio` (stop() closes it)
  try {
    show("loading");
    const [tilawa, quran, reference, hafsForms, maddSites] = await Promise.all([
      loadTilawa(),
      loadQuran(),
      settings.harakat ? loadReference().catch((e) => (console.error(e), null)) : null,
      riwayahWanted() ? loadHafsForms().catch((e) => (console.error(e), null)) : null,
      maddWanted() ? loadMaddSites().catch((e) => (console.error(e), null)) : null,
    ]);
    mushaf?.setText(quran);
    // Tilawati: a new session, or the one being resumed: its earlier mistakes in a softer red, and the page where
    // the reciter stopped.
    const base = (sessionId && getSession(sessionId)) || newSession(Date.now());
    activeSessionId = base.id;
    // The notes stay through a pause: the list is the session's, emptied when another session begins.
    if (notesSession !== base.id) clearNotes(document);
    notesSession = base.id;
    reviewAt = null;
    mushaf?.past(base.mistakes.map(wordKey), base.warnings.map(wordKey));
    show("mic-pending");
    // After mic-pending (which clears the stage): the mushaf rests on the page where the reciter stopped, lit.
    // Swiped away from the session's page: the take goes on from the page in view (browse.ts).
    const lastAt = base.last && mushaf ? mushaf.index(base.last.surah, base.last.ayah) : null;
    const place = resumePlace(lastAt, at, afterPause, lastAt !== null && (reader === null || (lastFound ? Math.abs(reader.page(lastAt) - reader.current) <= 1 : reader.page(lastAt) === reader.current)));
    const resumeAt = place.at;
    const shownAt = resumeAt ?? at;
    // ▶ after a pause: no turn and no glow; the page stays as the reciter left it.
    if (shownAt !== null && mushaf) void mushaf.lock(shownAt, continuing && resumeAt !== null);
    // When a word is judged: after the next word starts (tuned on the test bench, src/tune.ts).
    const confirmMs = tuned("app.confirmMs");
    const policy = { confirm: confirmMs ? { after: "delay" as const, ms: confirmMs } : { after: "next-word" as const }, minConfidence: tuned("app.minConfidence") };
    const session = passage ? tilawa.startMemorization(passage, policy) : tilawa.startFreeRecitation(policy);
    const current: Take = { session, mic: null, events: [], view: new RecitationView(quran, passage ?? null, resumeAt, place.fromLast ? base.last : null, shownAt !== null), audio, awake: null, pocket: null, passage: passage ?? null, base, startedAt: 0, saveTimer: 0, seen: new Map(),
      sound: { levels: 0, loud: 0, maxDb: -100, context: null, track: null, start: "", end: "" },
      harakat: evidenceOn && reference ? { watch: new HarakatWatch(reference), reference, carry: { prev: -1, open: null } } : null,
      evidenceSeen: 0,
      riwayah: evidenceOn && hafsForms ? new RiwayahWatch(hafsForms) : null,
      madd: evidenceOn && maddSites ? new MaddWatch(maddSites) : null,
      diag: evidenceOn && settings.diagnostics ? { model: `${tilawa.model.id}@${tilawa.model.version} ${tilawa.model.tier} ${tilawa.model.backend}`, checker: [], places: [], last: "" } : null };
    // The bench's report: every listed word judged and its margin, so a Hafs reading missed can be told apart from a
    // word never judged.
    if (current.diag && current.riwayah) {
      const diag = current.diag;
      let n = 0; // at most 300 lines: a long take keeps the rest of its report
      current.riwayah.onJudge = (k, m, layer) => void (n++ < 300 && diag.checker.push(`judged ${k} ${m === null ? "no-audio" : m.toFixed(1)} ${layer}`));
    }
    if (current.diag && current.madd) {
      const diag = current.diag;
      let n = 0;
      current.madd.onSite = (k, kind, r) => void (n++ < 300 && diag.checker.push(`timed ${k} ${kind === "l" ? "leen" : "munfasil"} ${r.toFixed(1)}`));
    }
    session.subscribe((e) => {
      // Tilawati: what was recited away from the reciter's place doesn't count (see PlaceGuard).
      const kept = current.view.handle(e);
      if (kept) current.events.push(e);
      if (current.harakat || current.riwayah || current.madd) readEvidence(current);
      if (current.harakat) followHarakat(current, e, kept);
      if (current.riwayah) followRiwayah(current, e, kept);
      if (current.madd) followMadd(current, e, kept);
      if (current.diag) noteForReport(current.diag, e, kept);
      // Recording with nothing to read it (reference unavailable, setting changed between takes): let it go.
      else if (!current.harakat && !current.riwayah && !current.madd) { const ev = session.evidence(); if (ev.length) ev.splice(0, ev.length); }
    });
    try {
      const sound = current.sound;
      const onLevel = (db: number) => {
        meter(db);
        sound.levels++;
        if (db > -50) sound.loud++;
        sound.maxDb = Math.max(sound.maxDb, db);
      };
      const mine = prepared;
      const mic = prepared ? { onLevel, prepared } : { onLevel };
      prepared = null;
      current.mic = await tilawa.listen(session, mic);
      sound.context = mine?.context ?? null;
      sound.track = mine ? (await mine.stream.catch(() => null))?.getAudioTracks()[0] ?? null : null;
    } catch (e) {
      session.dispose();
      closeLater(audio);
      showMicError(e);
      return;
    }
    take = current;
    owned = true;
    try {
      current.sound.start = audioState(current.sound, audio);
    } catch {
      current.sound.start = "?";
    }
    current.startedAt = performance.now();
    current.saveTimer = window.setInterval(() => {
      saveTake(current);
      // Tilawati: diagnostics keep every frame the model saw: a take ends after DIAG_MAX_MS so the phone keeps up.
      if (current.diag && take === current && !switching && performance.now() - current.startedAt > DIAG_MAX_MS) void stop().then(() => {
        $("place").textContent += " · " + t("Diagnostics: a take records 10 minutes at most.", "التشخيص: تُسجَّل كل تلاوة ١٠ دقائق على الأكثر.", "Diagnostic : une récitation enregistre 10 minutes au plus.");
      });
    }, 20_000);
    // iOS stops the microphone when the screen auto-locks: keep it awake for the whole take.
    current.awake = keepAwake();
    browseAt = null; // reciting now (a start that failed keeps the place chosen, review 2026-12-15)
    show("listening");
  } catch (e) {
    prepared?.release();
    if (!owned) closeLater(audio);
    if (e instanceof Error && e.name === "AbortError") return show(homeView());
    console.error(e);
    $("load-error-detail").textContent = e instanceof Error ? e.message : String(e);
    show("load-error");
  } finally {
    starting = false;
    continuing = standIn = false;
    clearTimeout(stillTimer);
    const wasResting = $("recitation").inert;
    for (const el of document.querySelectorAll<HTMLElement>("#recitation, .listen-actions, #notes-wrap")) el.inert = false;
    // Inert dropped the focus from ▶: back on the player's main button (keyboard, VoiceOver).
    if (wasResting && document.activeElement === document.body) $("btn-stop").focus({ preventScroll: true });
  }
}

/** Tilawati: what start() prepares inside the tap, when the tap had to await something first (replay). */
interface Ready {
  prepared: ReturnType<typeof prepareMic>;
  audio: AudioContext | null;
}

/** Tilawati: the session the notes list belongs to (start() empties it for another one). */
let notesSession: string | null = null;

/** Tilawati: start the same take over, from a clean page. */
async function replay() {
  const t = take;
  if (!t || starting || switching) return;
  switching = true;
  notesSession = null; // the abandoned attempt's notes go with it
  try {
    // Inside the tap, before stop() awaits: iOS only opens audio during the gesture. The microphone itself is asked
    // for once this take has let its own go (see prepareMic).
    const { freed, micFree } = micGate();
    const stopped = stop(true, false, micFree);
    const ready: Ready = { prepared: prepareMic(freed), audio: beepContext() };
    try {
      await stopped;
      // Undo what the abandoned attempt saved along the way (autosave): the session is as it was before it.
      if (getSession(t.base.id)) putSession(t.base);
    } catch (e) {
      ready.prepared?.release();
      closeLater(ready.audio);
      throw e;
    }
    await start(t.passage ?? undefined, ready, t.base.id);
  } finally {
    switching = false;
  }
}

/** Tilawati: resolves once stop() has let the old take's microphone go (not the rest of its wrap-up). */
function micGate(): { freed: Promise<void>; micFree: () => void } {
  let micFree!: () => void;
  const freed = new Promise<void>((r) => (micFree = r));
  return { freed, micFree };
}

/** Tilawati: replay or «+» is stopping one take and starting the next: the player's buttons wait. */
let switching = false;

/**
 * Tilawati: starts a take from «+» (a new session) or from a session to resume. During a recitation, the one
 * under way is saved and ended first: start() alone would refuse, and the old take would keep listening.
 */
function startFresh(sessionId: string | null = null, at: number | null = null) {
  closeIndex();
  closePages();
  if (take) void newTakeNow(sessionId, at);
  else void start(undefined, undefined, sessionId, at); // inside the tap: iOS opens the microphone
}

/** Tilawati: saves this session and starts a new one at once, to recite from another place. */
async function newTakeNow(sessionId: string | null = null, at: number | null = null) {
  if (!take || starting || switching) return;
  switching = true;
  try {
    // Inside the tap, before stop() awaits: iOS only opens audio during the gesture. The microphone itself is asked
    // for once this take has let its own go (see prepareMic).
    const { freed, micFree } = micGate();
    const stopping = stop(true, true, micFree);
    const ready: Ready = { prepared: prepareMic(freed), audio: beepContext() };
    let saved: boolean;
    try {
      saved = await stopping;
    } catch (e) {
      ready.prepared?.release();
      closeLater(ready.audio);
      throw e;
    }
    await start(undefined, ready, sessionId, at); // mic-pending clears the old place, its marks and lights
    if (take && !sessionId) {
      $("hint").hidden = false;
      $("hint").textContent = saved
        ? t("Saved. A new session: recite from the new place.", "حُفظت الجلسة. جلسة جديدة: اقرأ من الموضع الجديد.", "Séance enregistrée. Nouvelle séance : récitez depuis le nouveau passage.")
        : t("A new session: recite from the new place.", "جلسة جديدة: اقرأ من الموضع الجديد.", "Nouvelle séance : récitez depuis le nouveau passage.");
    }
  } finally {
    switching = false;
  }
}

/** Tilawati: a saved word as the mushaf keys it: "surah:ayah:display word". */
const wordKey = (m: { surah: number; ayah: number; word: number }) => `${m.surah}:${m.ayah}:${displayIndex(m.surah, m.ayah, m.word)}`;

/** Tilawati: saves the sitting so far into its session. Nothing is saved until something has been recited. */
function saveTake(t: Take): boolean {
  const sitting = {
    ayahs: ayahsRecited(t.events),
    mistakes: t.view.mistakes().map((m) => {
      const k = `${m.location.surah}:${m.location.ayah}:${m.location.word}:${m.errorClass}`;
      if (!t.seen.has(k)) t.seen.set(k, Date.now());
      return { ...m, at: t.seen.get(k)! };
    }),
    warnings: t.view.warnings,
    last: t.view.last,
    seconds: (performance.now() - t.startedAt) / 1000,
  };
  if (!sitting.ayahs.length && !sitting.mistakes.length && !sitting.warnings.length && !getSession(t.base.id)) return false;
  putSession(applySitting(t.base, sitting, Date.now()));
  return true;
}

/**
 * Tilawati: harakat warnings: reads the early layer as the engine records it, then each lock at the reciter's place
 * judges the words behind, and so does a pause. Without diagnostics, what was read is let go at once, so a long take
 * stays light.
 */
function followHarakat(t: Take, e: EngineEvent, kept: boolean) {
  const h = t.harakat!;
  if (e.type !== "position") return;
  if (e.state !== "locked" || !e.expected || !kept) {
    // No new word: a pause on the last one judges it (the next lock can be a while, at the end of an ayah).
    showWarnings(t, h.watch.settle(e.timeMs));
    return;
  }
  const i = h.reference.index(e.expected.surah, e.expected.ayah, e.expected.word);
  if (i >= 0) showWarnings(t, h.watch.lock(i, e.timeMs));
  showWarnings(t, h.watch.settle(e.timeMs));
}

/**
 * The model's new rows since the last read, for the harakat warnings (its early layer) and the Hafs readings (its
 * top-k). Without diagnostics, what was read is let go at once, so a long take stays light.
 */
function readEvidence(t: Take) {
  const ev = t.session.evidence();
  for (let i = t.evidenceSeen; i < ev.length; i++) {
    const heads = ev[i].heads, top = ev[i].posteriors;
    if (heads && t.harakat) t.harakat.watch.add(decodeEarly(heads, t.harakat.carry));
    if (heads && t.madd) t.madd.addTiming(heads);
    if (t.riwayah) {
      if (heads) t.riwayah.addEarly(heads);
      if (top) t.riwayah.add(top);
    }
  }
  if (t.diag) t.evidenceSeen = ev.length;
  else { ev.splice(0, ev.length); t.evidenceSeen = 0; }
}

/**
 * Tilawati: the Warsh words read the Hafs way: each lock at the reciter's place judges the listed words behind it, and
 * so does a pause. Each is a mistake like the engine's (red, a beep, a note, kept in the session).
 */
function followRiwayah(t: Take, e: EngineEvent, kept: boolean) {
  if (e.type !== "position") return;
  const w = t.riwayah!;
  if (e.state === "locked" && e.expected && kept) hafsReadings(t, w.lock(e.expected, e.timeMs), e.timeMs);
  hafsReadings(t, w.settle(e.timeMs), e.timeMs);
}

/** Tilawati: Warsh's madds as the reciter goes: a leen before a hamza held short is orange (madd-check.ts). */
function followMadd(t: Take, e: EngineEvent, kept: boolean) {
  if (e.type !== "position") return;
  const w = t.madd!;
  if (e.state === "locked" && e.expected && kept) shortMadds(t, w.lock(e.expected, e.timeMs));
  shortMadds(t, w.settle(e.timeMs));
}

function shortMadds(t: Take, found: ReturnType<MaddWatch["lock"]>) {
  for (const f of found) {
    t.view.warn(f.location, f.kind);
    debugLog(`madd ${f.kind} ${f.location.surah}:${f.location.ayah}:${f.location.word} ${f.ratio.toFixed(2)}`);
    t.diag?.checker.push(`madd ${f.kind} ${f.location.surah}:${f.location.ayah}:${f.location.word} ${f.ratio.toFixed(2)}`);
  }
}

function hafsReadings(t: Take, found: ReturnType<RiwayahWatch["lock"]>, timeMs: number) {
  for (const f of found) {
    const { surah, ayah, word } = f.location;
    const e = { type: "checker", v: 1, id: `${WARSH ? "hafs" : "warsh"}-${surah}:${ayah}:${word}`, timeMs, state: "confirmed", errorClass: WARSH ? "hafs_reading" : "warsh_reading", location: f.location, confidence: 1, expected: f.expected, observed: f.heard, ...(f.rule ? { rule: f.rule } : {}) } as unknown as CheckerEvent;
    const what = WARSH ? "hafs" : "warsh"; // the reading heard
    debugLog(`${what} ${surah}:${ayah}:${word} by ${f.margin.toFixed(1)}`);
    t.diag?.checker.push(`${what} ${surah}:${ayah}:${word} by ${f.margin.toFixed(1)}`);
    if (t.view.handle(e)) t.events.push(e);
  }
}

function showWarnings(t: Take, warnings: ReturnType<HarakatWatch["lock"]>) {
  for (const w of warnings) {
    const at = t.harakat!.reference.place(w.word);
    if (!at) continue;
    t.view.warn(at, w.kind, { expected: w.expectedWord, heard: w.heardWord });
    debugLog(`warn ${w.kind} ${at.surah}:${at.ayah}:${at.word} ${w.expected}>${w.heard}`);
    t.diag?.checker.push(`warn ${w.kind} ${at.surah}:${at.ayah}:${at.word} ${w.expected}>${w.heard}`);
  }
}

/** Tilawati: with diagnostics on, the longest take (its evidence stays in memory until it ends). */
const DIAG_MAX_MS = 10 * 60_000;

/** Tilawati: diagnostics: each new locked word, and every checker event (with whether the take kept it). */
function noteForReport(d: NonNullable<Take["diag"]>, e: EngineEvent, kept: boolean) {
  const at = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
  if (e.type === "position") {
    const w = e.expected; // where the tracker is locked (the engine's own lock bookkeeping uses it too)
    if (e.state !== "locked" || !w) return;
    const k = `${w.surah}:${w.ayah}:${w.word}`;
    if (k !== d.last) d.places.push(`${at(e.timeMs)} ${(d.last = k)}${kept ? "" : " (ignored)"}`);
  } else if (e.type === "checker") {
    const { surah, ayah, word } = e.location;
    d.checker.push(`${at(e.timeMs)} ${e.state} ${e.errorClass} ${surah}:${ayah}:${word} c${e.confidence.toFixed(2)}${e.observed ? ` heard=${e.observed}` : ""}${e.expected ? ` expected=${e.expected}` : ""}${kept ? "" : " (dropped)"}`);
  }
}

/** Tilawati: diagnostics: the take's report, kept on the device until it is copied. */
function reportTake(t: Take) {
  if (!t.diag) return;
  try {
    saveReport(buildReport({
      startedAt: Date.now() - (performance.now() - t.startedAt),
      seconds: (performance.now() - t.startedAt) / 1000,
      model: t.diag.model,
      mode: t.passage ? `passage ${t.passage.surah}:${t.passage.fromAyah}-${t.passage.toAyah}` : "free",
      recited: ayahsRecited(t.events).map((a) => `${a.surah}:${a.ayah}`),
      checker: t.diag.checker,
      places: t.diag.places,
      mic: `start: ${t.sound.start} · end: ${t.sound.end} · levels ${t.sound.levels} (${t.sound.loud} above -50 dB), loudest ${Math.round(t.sound.maxDb)} dB`,
      evidence: t.session.evidence(),
    }));
  } catch (e) {
    console.error(e);
  }
  renderDiagnostics();
}

/** The place line once paused, when the take never found the reciter. */
const PAUSED = t("Paused", "متوقّف مؤقتًا", "En pause");

/** Ends the take. Resolves with whether its session was saved. */
async function stop(quiet = false, save = true, micFree?: () => void): Promise<boolean> {
  const t = take;
  if (!t) { micFree?.(); return false; }
  $<HTMLButtonElement>("btn-stop").disabled = true;
  t.sound.end = audioState(t.sound, t.audio);
  try {
    await t.mic?.stop(); // ends the session: its final events arrive through subscribe
  } catch (e) {
    console.error(e);
  }
  if (micFree) {
    // Replay, «+»: the old beep context goes too before the next take asks for the microphone (no audio change on
    // iOS while the new capture starts). Its last beep doesn't matter: the next take begins.
    await t.audio?.close().catch(() => {});
    micFree();
  }
  take = null;
  lastFound = t.view.last !== null;
  disarmErase();
  clearInterval(t.saveTimer);
  // The last words, once the take is over (the Hafs readings before saving: they are mistakes).
  if (t.harakat || t.riwayah || t.madd) readEvidence(t);
  if (t.riwayah) {
    t.view.quiet = true;
    hafsReadings(t, t.riwayah.finish(), performance.now() - t.startedAt);
  }
  if (t.madd) {
    shortMadds(t, t.madd.finish(performance.now() - t.startedAt));
    // Munfasil over the whole recitation: one remark, not a word in orange (madd-check.ts).
    const m = t.madd.summary();
    if (m) debugLog(`munfasil ${m.count} median ${m.median.toFixed(1)}`);
    if (m?.short) t.view.remark("munfasil", WARNING_LABELS.munfasil, WARNING_TEXTS.munfasil);
  }
  t.view.beeps.clear(); // the take is over: a beep still waiting for a mistake to be sure doesn't come
  const saved = save && saveTake(t);
  if (t.harakat) showWarnings(t, t.harakat.watch.finish());
  reportTake(t);
  t.pocket?.exit(false); // the take ended, not a finger: the next tap goes through
  t.awake?.release();
  if (!micFree) closeLater(t.audio); // after the session's final events (and their beeps)
  $<HTMLButtonElement>("btn-stop").disabled = false;
  const recited = ayahsRecited(t.events);
  t.session.dispose();
  meter(-100);
  if (quiet) return saved; // replay, «+»: start() follows at once
  // Paused on the same screen, still in reading mode: the page as it was, its notes behind their button. A take that
  // never found the reciter just says it is paused (no long message over the page).
  show("paused");
  refreshNotes(document);
  if (!recited.length) $("place").textContent = PAUSED;
  // The recited ayahs lit, on the page where the reciter paused: the mushaf doesn't turn back to where the take began.
  const f = field;
  if (f) {
    const lit = recited.map((a) => f.index(a.surah, a.ayah));
    if (mushaf) mushaf.lit(lit, false);
    else f.lit(lit);
  }
  return saved;
}

/** A surah's name in the page's language (the Arabic name drops the leading "سورة"). */
function surahLabel(ayah: { surahName: string; surahNameEn: string } | undefined, surah: number): string {
  if (!ayah) return t(`Surah ${surah}`, `سورة ${surah}`, `Sourate ${surah}`);
  return AR ? ayah.surahName.replace(/^\S+\s/, "") : ayah.surahNameEn;
}

const MIC_HELP_AR = {
  denied: ["الميكروفون محجوب.", "يحتاج تلاوة الميكروفون ليسمعك. اسمح به من الأيقونة بجانب شريط العنوان (أو من إعدادات الموقع في متصفحك)، ثم حاول مرة أخرى. على الآيفون: الإعدادات › Safari › الميكروفون."],
  unavailable: ["لم نجد ميكروفونًا.", "وصّل ميكروفونًا، أو أغلق التطبيقات التي قد تستخدمه، ثم حاول مرة أخرى."],
  "insecure-context": ["هذه الصفحة لا تستطيع استخدام الميكروفون.", "المتصفحات تسمح بالميكروفون في الصفحات الآمنة (https) فقط. افتح التطبيق من عنوانه الآمن (https)."],
} as const;

const MIC_HELP_FR = {
  denied: ["L'accès au micro est bloqué.", "Tilawa a besoin du micro pour vous entendre. Autorisez-le depuis l'icône à côté de la barre d'adresse (ou dans les réglages du site de votre navigateur), puis réessayez. Sur iPhone : Réglages › Safari › Microphone."],
  unavailable: ["Aucun micro trouvé.", "Branchez un micro, ou fermez les applications qui pourraient l'utiliser, puis réessayez."],
  "insecure-context": ["Cette page ne peut pas utiliser le micro.", "Les navigateurs n'autorisent le micro que sur les pages sécurisées (https). Ouvrez l'application depuis son adresse sécurisée (https)."],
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
    "Browsers only allow the microphone on secure (https) pages. Open the app from its secure (https) address.",
  ],
} as const;

function showMicError(e: unknown) {
  const reason = (e as { reason?: keyof typeof MIC_HELP }).reason;
  const [title, detail] = (AR ? MIC_HELP_AR : LANG === "fr" ? MIC_HELP_FR : MIC_HELP)[reason && reason in MIC_HELP ? reason : "unavailable"];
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

/** Tilawati: while held at a mistake and the reciter carries on, the beep repeats this often. */
const HELD_BEEP_MS = 4000;

class RecitationView {
  /** The notes list outlives a take (a pause keeps it), but the engine numbers its notes from 1 again in each take. */
  private static takes = 0;
  private readonly tag = `t${++RecitationView.takes}:`;
  /** Tilawati: the take is over: what is still found is listed and saved, with no beep and no hold. */
  quiet = false;
  private shown: string | null = null;
  private lastState = "";
  private spans: HTMLSpanElement[] = [];
  private readonly marks = new Map<string, CheckerEvent>();
  private readonly ayah = $("ayah");
  /** Tilawati: the last word Tilawa locked on, where a resumed session picks up. */
  last: WordRef | null = null;
  /** Tilawati: keeps the take on the reciter's place; a jump elsewhere is a mistake (see PlaceGuard). */
  private readonly guard: PlaceGuard;
  /** Tilawati: each jump away, as a mistake on the word that should have come next. */
  readonly strays: { id: string; errorClass: string; location: { surah: number; ayah: number; word: number } }[] = [];
  readonly quran: QuranText;

  /**
   * Tilawati: resuming a session, the mushaf already shows the reciter's page: it stays there while Tilawa searches,
   * rather than turning through every candidate page. The first lock turns to the place in one go if it's elsewhere.
   */
  readonly resuming: boolean;

  /** The page stays where the take opened (a resumed session, or a place chosen in the index) while Tilawa searches. */
  readonly stays: boolean;

  constructor(quran: QuranText, passage: MemorizationPassage | null, resumeAt: number | null = null, resumeWord: WordRef | null = null, stays = false) {
    this.resuming = resumeAt !== null;
    this.stays = this.resuming || stays;
    // Where the reciter stopped: a jump away from it says where to go back to.
    if (this.resuming) this.last = resumeWord;
    // The basmala before a surah can lock on al-Fatiha's first ayah or an-Naml 27:30 (which ends with one): not a jump.
    this.guard = new PlaceGuard((i) => mushaf?.page(i) ?? i, resumeAt, mushaf ? [BASMALA, mushaf.index(27, 30)] : [BASMALA]);
    this.quran = quran;
    this.ayah.replaceChildren();
    delete this.ayah.dataset.ref;
    delete this.ayah.dataset.word;
    // ▶ after a pause (still in reading mode): the place line keeps the reciter's place, and no hint comes over the page.
    // The paused screen may still be standing in: nothing on it is rewritten but the place, rebuilt from the last word.
    const still = continuing;
    const was = resumeWord && quran.get(ayahKey(resumeWord.surah, resumeWord.ayah));
    if (still && resumeWord && was) $("place").textContent = `${surahLabel(was, was.surah)} ${ayahKey(resumeWord.surah, ayahNumber(resumeWord.surah, resumeWord.ayah))}`; // as showWord writes it
    else if (!still) $("place").textContent = passage ? `${this.surahName(passage.surah)} ${passage.surah}:${passage.fromAyah}–${passage.toAyah}` : t("Listening", "جارٍ الاستماع", "À l'écoute");
    $("hint").textContent = passage ? t("Begin the passage when you're ready.", "ابدأ المقطع متى شئت.", "Commencez le passage quand vous voulez.") : t("Recite a few words. Tilawa will find your place.", "اقرأ بضع كلمات، وسيعرف تلاوة موضعك.", "Récitez quelques mots, et Tilawa trouvera votre passage.");
    $("hint").hidden = still;
    delete $("hint").dataset.tone; // a new take starts calm
    $("live-title").textContent = t("Listening", "جارٍ الاستماع", "À l'écoute");
  }

  /** Returns false for what was recited away from the reciter's place, which the take doesn't keep. */
  handle(e: EngineEvent): boolean {
    if (e.type === "position") return this.position(e);
    if (e.type === "checker") {
      // A mistake belongs to the take if it was made at the place, decided once, when it is first reported. Taking a
      // mistake back (resolved, uncertain) always goes through, wherever the reciter is by then.
      // Decided once per id: an id turned away stays turned away, whatever the checker says about it later.
      if (this.droppedIds.has(e.id)) return false;
      // Checking off (the player's checking button): nothing new, only taking back a mistake already shown.
      if (!heedsChecker(settings.checkOn, this.keptIds.has(e.id), e.state)) return false;
      // Test bench: red only once the engine is sure (src/tune.ts).
      if (e.state === "suspected" && tuned("app.redOn") === 1) return true;
      const at = this.placeOf(e.location);
      if (e.state === "suspected" || e.state === "confirmed") {
        if (!this.keptIds.has(e.id)) {
          const away = mushaf && !this.guard.accepts(mushaf.index(e.location.surah, e.location.ayah));
          // Stopped at a mistake: what is recited past it doesn't count.
          const past = this.stopping && at && this.hold.beyond(at);
          if (away || past) {
            this.droppedIds.add(e.id);
            return false;
          }
          this.keptIds.add(e.id);
        }
        if (this.stopping && !this.quiet && at && isShown(e)) this.hold.mistake(e.id, at);
      } else if (!this.keptIds.has(e.id)) return false;
      else {
        this.hold.takenBack(e.id);
        if (!this.hold.at) this.unhold();
      }
      this.checker(e);
    }
    return true;
  }

  /** Tilawati: "stop at a mistake" (setting): the take holds on a mistake's word until it is recited again. */
  private get stopping() {
    return settings.onMistake === "stop" && settings.checkOn;
  }

  /**
   * Tilawati: checking, or stopping, turned off mid-take: a stop on a mistake lets go, and checking off, the "another
   * place" hint turns calm. The red already shown stays, and so do the mistakes already counted.
   */
  checkingChanged() {
    if (!settings.checkOn) delete $("hint").dataset.tone;
    if (this.stopping) return;
    this.hold.clear();
    this.unhold();
  }
  private readonly hold = new MistakeStop();
  private holding = false;
  get isHolding() {
    return this.holding;
  }
  /** Tilawati: hifz mode: the words recited in this take, "ayah index:display word". */
  private readonly revealed = new Set<string>();
  private followedAt: At | null = null;
  /** The word count of the ayah followedAt is in. */
  private followedWords = 0;
  /** When the held beep last played: it repeats while the reciter carries on, so one not looking hears it too. */
  private heldBeepAt = -Infinity;
  private readonly droppedIds = new Set<string>();

  private placeOf(w: { surah: number; ayah: number; word: number }): Place | null {
    return mushaf ? [mushaf.index(w.surah, w.ayah), w.word] : null;
  }

  /** Tilawati: holding on a mistake: a red hint saying where to go back to. */
  private held() {
    if (!this.hold.at) return;
    this.holding = true;
    if (performance.now() - this.heldBeepAt > HELD_BEEP_MS) {
      this.heldBeepAt = performance.now();
      mistakeBeep();
    }
    const w = this.marksAt(this.hold.at);
    $("hint").hidden = false;
    $("hint").dataset.tone = "error";
    $("hint").textContent = w
      ? t(`Stopped at the mistake. Go back to «${w}».`, `توقّف عند الخطأ. أعد من «${w}».`, `Arrêt à l'erreur. Reprenez à « ${w} ».`)
      : t("Stopped at the mistake. Go back and recite it again.", "توقّف عند الخطأ. ارجع وأعد قراءته.", "Arrêt à l'erreur. Revenez en arrière et récitez-le à nouveau.");
  }

  private unhold() {
    if (!this.holding) return;
    this.holding = false;
    $("hint").hidden = true;
    delete $("hint").dataset.tone;
  }

  /** The display text of the held word. */
  private marksAt(at: Place): string | null {
    for (const m of this.marks.values()) {
      const p = this.placeOf(m.location);
      if (p && p[0] === at[0] && p[1] === at[1]) {
        const { surah, ayah, word } = m.location;
        return this.quran.get(ayahKey(surah, ayah))?.words[displayIndex(surah, ayah, word)] ?? null;
      }
    }
    return null;
  }

  /** Tilawati: the ids of the checker's mistakes made at the reciter's place. */
  private readonly keptIds = new Set<string>();

  /**
   * Tilawati: the take's mistakes, for the session: every mistake made at the reciter's place, corrected or not
   * (see MistakeLog), and each jump away.
   */
  private readonly log = new MistakeLog();
  mistakes() {
    return [...this.log.list(), ...this.strays];
  }

  /** Tilawati: the word after this one, in mushaf order. */
  private nextWord(w: WordRef) {
    const a = this.quran.get(ayahKey(w.surah, w.ayah));
    if (a && displayIndex(w.surah, w.ayah, w.word + 1) < a.words.length) return { surah: w.surah, ayah: w.ayah, word: w.word + 1 };
    if (this.quran.has(ayahKey(w.surah, w.ayah + 1))) return { surah: w.surah, ayah: w.ayah + 1, word: 1 };
    if (w.surah < 114) return { surah: w.surah + 1, ayah: 1, word: 1 };
    return { surah: w.surah, ayah: w.ayah, word: w.word }; // the end of the mushaf
  }

  /** Tilawati: the reciter went to another place. One beep, the next word in red, and the page stays. */
  private leftPlace() {
    if (!this.last) return;
    const next = this.nextWord(this.last);
    // Checking off: no mistake, no beep; the page still waits on the reciter's place, and says so calmly.
    const checking = settings.checkOn;
    const same = (s: { location: typeof next }) => s.location.surah === next.surah && s.location.ayah === next.ayah && s.location.word === next.word;
    if (checking) {
      if (!this.strays.some(same)) {
        const stray = { id: `stray-${this.strays.length}`, errorClass: "left_place", location: next };
        this.strays.push(stray);
        // Its red word is listed too, like any other (the review, 2026-12-13).
        this.listNote(this.tag + stray.id, "left_place", t("Went to another place", "انتقال إلى موضع آخر", "Passage à un autre endroit"), next, "", {});
      }
      mushaf?.mark(next.surah, next.ayah, displayIndex(next.surah, next.ayah, next.word), true);
      mistakeBeep();
    }
    debugLog(`left place after ${this.last.surah}:${this.last.ayah}:${this.last.word}`);
    $("hint").hidden = false;
    if (checking) $("hint").dataset.tone = "error";
    else delete $("hint").dataset.tone;
    $("hint").textContent = t(
      `That's another place. Go back to ${this.surahName(next.surah)} ${Math.max(1, shownAyah(next.surah, next.ayah))}.`,
      `هذا موضع آخر. عُد إلى ${this.surahName(next.surah)}، الآية ${toArabicDigits(Math.max(1, shownAyah(next.surah, next.ayah)))}.`,
      `C'est un autre passage. Revenez à ${this.surahName(next.surah)} ${Math.max(1, shownAyah(next.surah, next.ayah))}.`,
    );
  }

  private surahName(surah: number) {
    return surahLabel(this.quran.get(ayahKey(surah, 1)), surah);
  }

  private position(e: PositionEvent): boolean {
    if (e.state !== this.lastState) debugLog(`position ${(this.lastState = e.state)}`);
    const top = e.observed[0];
    // Tilawati: away from the place, the mushaf and the "go back" hint wait there until a lock comes back.
    if (this.guard.isAway && !(top && e.state === "locked")) return false;
    if (this.holding) { /* the "go back" hint stays */ }
    else if (e.state === "lost") {
      $("hint").textContent = t("Lost your place. Keep reciting and Tilawa will find it again.", "ضاع الموضع. واصل القراءة وسيجده تلاوة من جديد.", "Passage perdu. Continuez à réciter et Tilawa le retrouvera.");
      $("hint").hidden = false; // said, whatever the start (a lock hides it again)
    }
    else if (e.state === "acquiring" && !this.shown) $("hint").textContent = t("Finding your place…", "جارٍ تحديد موضعك…", "Recherche de votre passage…");
    if (e.state === "ambiguous" && !this.holding) {
      $("hint").hidden = false;
      $("hint").textContent = t("A few places match. Keep going.", "أكثر من موضع يطابق. واصل القراءة.", "Plusieurs passages correspondent. Continuez.");
    }
    // Only a locked position moves the display: ambiguous candidates would flicker between ayahs.
    // The field shows them instead: every candidate flashes where it is in the Quran.
    const locked = !!top && e.state === "locked";
    // Found: «recite a few words» (or «finding your place») goes, the green words say it (the user's report,
    // 2026-12-15: it stayed over the page). A mistake's hint stays.
    if (locked && !this.holding && !this.guard.isAway && $("hint").dataset.tone !== "error") $("hint").hidden = true; // away: the «go back» hint stays
    // Said only when it changes: the badge is a live region.
    const live = locked ? t("Following you", "يتابعك", "Vous suit") : t("Listening", "جارٍ الاستماع", "À l'écoute");
    if ($("live-title").textContent !== live) $("live-title").textContent = live;
    // Coming out of a search, the words appear as marks first, then resolve into text (as the field fades).
    if (locked && (!this.shown || this.ayah.classList.contains("adrift"))) {
      this.ayah.classList.add("forming");
      setTimeout(() => this.ayah.classList.replace("forming", "resolving"), 450);
      setTimeout(() => this.ayah.classList.remove("resolving"), 1600);
    }
    this.ayah.classList.toggle("adrift", !locked);
    if (!top || !locked) {
      // Tilawati: once the place is found, the page stays on it while Tilawa searches (see PlaceGuard).
      if (this.guard.anchor === null && !this.stays) field?.search(e.observed.map((o) => field!.index(o.word.surah, o.word.ayah)));
      return true;
    }
    // Tilawati: stopped at a mistake, the page waits on its word, and the place stays there too.
    const at = this.stopping ? this.placeOf(top.word) : null;
    if (at && this.hold.beyond(at)) {
      this.hold.position(at);
      this.held();
      return false;
    }
    if (mushaf) {
      const w = top.word, words = this.quran.get(ayahKey(w.surah, w.ayah))?.words.length ?? -1;
      const verdict = this.guard.check(mushaf.index(w.surah, w.ayah), e.timeMs, displayIndex(w.surah, w.ayah, w.word), words);
      if (verdict === "left") this.leftPlace();
      if (verdict === "left" || verdict === "away" || verdict === "pending") return false;
      if (verdict === "moved") {
        debugLog(`moved to ${top.word.surah}:${top.word.ayah}`);
        this.hold.clear();
        this.unhold();
      }
    }
    if (at && this.hold.position(at) === "released") this.unhold();
    field?.lock(field.index(top.word.surah, top.word.ayah));
    $("hint").hidden = true;
    delete $("hint").dataset.tone;
    this.last = top.word;
    this.showWord(top.word);
    return true;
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
      const shown = shownAyah(w.surah, w.ayah);
      marker.textContent = ayahEnd(shown);
      if (shown) this.ayah.append(marker);
      this.ayah.dataset.ref = key;
      $("place").textContent = `${surahLabel(ayah, ayah.surah)} ${ayahKey(w.surah, ayahNumber(w.surah, w.ayah))}`;
      for (const m of this.marks.values()) this.applyMark(m);
      for (const k of this.warns) {
        const [s, a, wd] = k.split(":").map(Number);
        if (s === w.surah && a === w.ayah) this.spans[displayIndex(s, a, wd)]?.classList.add("warn");
      }
    }
    const at = displayIndex(w.surah, w.ayah, w.word);
    // Keep the current word in view when the ayah is taller than the stage.
    const now = this.spans[at], wrap = this.ayah.parentElement!;
    if (now && wrap.scrollHeight > wrap.clientHeight)
      wrap.scrollTo({ top: now.offsetTop - wrap.clientHeight / 2 + now.offsetHeight / 2, behavior: "smooth" });
    // Tilawati: hifz mode: the words recited in this take, as on the page (see hifz.ts).
    const here = mushaf ? { i: mushaf.index(w.surah, w.ayah), w: at } : null;
    if (here && (this.followedAt?.i !== here.i || this.followedAt.w !== here.w)) {
      const before = this.followedAt, beforeWords = this.followedWords;
      for (const p of passed(before, here, (i) => (i === here.i ? this.spans.length : i === before?.i ? beforeWords : 0))) this.revealed.add(`${p.i}:${p.w}`);
      this.followedAt = here;
      this.followedWords = this.spans.length;
    }
    // Test bench: the green may stay a word or two behind the engine's guess (src/tune.ts).
    const green = Math.max(0, at - tuned("app.greenLag"));
    this.spans.forEach((s, i) => {
      s.classList.toggle("said", i < green);
      s.classList.toggle("current", i === green);
      s.classList.toggle("revealed", !!here && this.revealed.has(`${here.i}:${i}`));
    });
    this.ayah.dataset.word = String(w.word);
    mushaf?.follow(w.surah, w.ayah, green);
  }

  // Tilawati: live. A word turns red as soon as a mistake is *suspected* (omissions are only confirmed two ayahs
  // later or at the end); its one beep waits until it is sure (BeepGate). It stays red for the session, corrected or
  // not; only an unclear call (uncertain) takes it back, and then it never beeps. Every red word is listed.
  readonly beeps = new BeepGate(() => { if (!this.quiet) mistakeBeep(); });
  private checker(e: CheckerEvent) {
    debugLog(`checker ${e.state} ${e.errorClass} ${e.location.surah}:${e.location.ayah}:${e.location.word + 1}`);
    if (!isShown(e)) return;
    if (e.state === "suspected" || e.state === "confirmed") {
      const prev = this.marks.get(e.id);
      const moved = !!prev && (prev.location.word !== e.location.word || prev.errorClass !== e.errorClass);
      if (prev && prev.location.word !== e.location.word) this.unmark(prev);
      this.marks.set(e.id, e);
      this.applyMark(e);
      if (e.state === "confirmed") this.beeps.confirmed(e.id);
      else this.beeps.suspected(e.id);
      // Listed as soon as it is red (the user's report, 2026-12-13: two red words, an empty list), and written again
      // once confirmed (where and what it is can change); an unsure call takes it off (below).
      const old = document.querySelector(`[data-note="${CSS.escape(this.tag + e.id)}"]`);
      if (!old || moved || e.state === "confirmed") this.putNote(e, old);
      this.log.note(e.id, e.errorClass, e.location, { expected: sounds(e.expected), heard: sounds(e.observed), rule: ruleOf(e) });
    } else if (e.state === "uncertain" && this.marks.has(e.id)) {
      // Tilawati: only an unsure call is taken back. A corrected mistake (resolved) stays red: it was still a slip.
      this.log.unsure(e.id);
      this.beeps.takenBack(e.id);
      this.unmark(this.marks.get(e.id)!);
      this.marks.delete(e.id);
      document.querySelector(`[data-note="${CSS.escape(this.tag + e.id)}"]`)?.remove();
      refreshNotes(document);
    }
  }

  /** Tilawati: erases the take's mistakes: no more red, no notes, no hold. Later news about them is ignored. */
  erase() {
    this.beeps.clear();
    for (const m of this.log.clear()) this.droppedIds.add(m.id);
    for (const id of this.marks.keys()) this.droppedIds.add(id);
    this.marks.clear();
    this.strays.length = 0;
    this.warns.clear();
    this.warnings.length = 0;
    for (const s of this.spans) {
      s.classList.remove("mark", "warn");
      s.removeAttribute("title");
      delete s.dataset.mark;
    }
    mushaf?.clearMarks();
    clearNotes(document);
    this.hold.clear();
    this.unhold();
  }

  /** Tilawati: harakat and madd warnings (orange), by "surah:ayah:word". A word in red stays red. */
  private readonly warns = new Set<string>();
  /** Tilawati: the take's warnings, for the session: once per word, with when they came. */
  readonly warnings: { errorClass: string; location: WordRef; expected?: string; heard?: string; at: number }[] = [];
  warn(w: WordRef, kind: string, heard: { expected?: string; heard?: string } = {}) {
    if (!settings.checkOn || !orangeOn()) return; // checking off, or the orange warnings: none drawn
    const k = `${w.surah}:${w.ayah}:${w.word}`;
    // Saved once per word and kind; drawn once per word; listed under the mushaf like a mistake.
    if (!this.warnings.some((x) => x.errorClass === kind && `${x.location.surah}:${x.location.ayah}:${x.location.word}` === k)) {
      this.warnings.push({ errorClass: kind, location: { surah: w.surah, ayah: w.ayah, word: w.word }, ...heard, at: Date.now() });
      this.listNote(`warn-${k}-${kind}`, "warn", WARNING_LABELS[kind] ?? kind, w, WARNING_TEXTS[kind] ?? "", heard);
    }
    if (this.warns.has(k)) return;
    this.warns.add(k);
    mushaf?.warn(w.surah, w.ayah, displayIndex(w.surah, w.ayah, w.word));
    this.spanFor(w)?.classList.add("warn");
  }

  /** Tilawati: a remark on the whole recitation (not a word), listed under the mushaf in orange. */
  remark(id: string, label: string, text: string) {
    if (!settings.checkOn || !orangeOn()) return;
    if (document.querySelector(`[data-note="remark-${CSS.escape(id)}"]`)) return;
    const li = document.createElement("li");
    li.className = "note note-warn";
    li.dataset.note = `remark-${id}`;
    li.dataset.class = id;
    const head = document.createElement("span");
    head.className = "note-head";
    head.textContent = label;
    const body = document.createElement("span");
    body.className = "note-text";
    body.textContent = text;
    li.append(head, body);
    $("notes").append(li);
    refreshNotes(document);
  }

  /** Tilawati: whether the take has mistakes to erase. */
  get hasMistakes() {
    return this.log.list().length > 0 || this.strays.length > 0 || this.warnings.length > 0;
  }

  private unmark(e: CheckerEvent) {
    const { surah, ayah, word } = e.location;
    // Another open mistake on the same word keeps it red.
    for (const [id, m] of this.marks)
      if (id !== e.id && m.location.surah === surah && m.location.ayah === ayah && m.location.word === word) return;
    // So does a jump away recorded there.
    if (this.strays.some((s) => s.location.surah === surah && s.location.ayah === ayah && s.location.word === word)) return;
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

  /** A mistake's line in the list, in the place of the one it had (`old`), or last. */
  private putNote(e: CheckerEvent & { errorClass: keyof typeof EXPLAIN }, old: Element | null) {
    this.addNote(e);
    if (old) old.replaceWith($("notes").lastElementChild!);
    refreshNotes(document);
  }

  private addNote(e: CheckerEvent & { errorClass: keyof typeof EXPLAIN }) {
    const x = EXPLAIN[e.errorClass];
    const rule = ruleOf(e);
    this.listNote(this.tag + e.id, e.errorClass, rule ? `${x.label} · ${ruleLabel(rule)}` : x.label, e.location, x.text, { expected: sounds(e.expected), heard: sounds(e.observed) });
  }

  /**
   * Tilawati: a line in the list under the mushaf: what it is, where, the word, and what the model heard there in
   * place of what is written (its sounds, as vowelled letters), so a reciter can tell their slip from the model's.
   */
  private listNote(id: string, kind: string, label: string, w: WordRef, text: string, heard: { expected?: string; heard?: string }) {
    const { surah, ayah, word } = w;
    const li = document.createElement("li");
    li.className = kind === "warn" ? "note note-warn" : "note";
    li.dataset.note = id;
    li.dataset.class = kind;
    const head = document.createElement("span");
    head.className = "note-head";
    head.textContent = `${label} · ${surah}:${ayah}`;
    const written = this.quran.get(ayahKey(surah, ayah))?.words[displayIndex(surah, ayah, word)];
    if (written) {
      const ar = document.createElement("span");
      ar.className = "note-word";
      ar.lang = "ar";
      ar.dir = "rtl";
      ar.textContent = written;
      head.append(" ", ar);
    }
    li.append(head);
    if (text) {
      const body = document.createElement("span");
      body.className = "note-text";
      body.textContent = text;
      li.append(body);
    }
    const line = heardLine(heard);
    if (line) li.append(line);
    $("notes").append(li);
    refreshNotes(document);
  }
}

/** Tilawati: a Hafs reading's rule (riwayah-check.ts puts it on the event it makes). */
function ruleOf(e: CheckerEvent): string | undefined {
  const r = (e as { rule?: unknown }).rule;
  return typeof r === "string" ? r : undefined;
}

/** Tilawati: the engine's sounds for a word (a string, or a list of tokens), or nothing. */
function sounds(v: unknown): string | undefined {
  if (Array.isArray(v)) return v.join("") || undefined;
  return typeof v === "string" && v ? v : undefined;
}

/** Tilawati: «heard X for Y»: what the model heard, as vowelled letters, beside what is written; null if not heard. */
function heardLine(h: { expected?: string; heard?: string }): HTMLElement | null {
  const r = said(h.expected, h.heard);
  if (!r.heard) return null;
  const el = document.createElement("span");
  el.className = "note-said";
  const word = (text: string) => { const b = document.createElement("b"); b.lang = "ar"; b.dir = "rtl"; b.textContent = text; return b; };
  if (r.expected && r.expected !== r.heard)
    el.append(t("Heard ", "سُمِع ", "Entendu "), word(r.heard), t(" for ", " بدل ", " au lieu de "), word(r.expected));
  else el.append(t("Heard ", "سُمِع ", "Entendu "), word(r.heard));
  return el;
}

const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
/** A number in the interface: Arabic-Indic digits in Arabic, Western ones otherwise. */
const num = (n: number) => (AR ? toArabicDigits(n) : String(n));

// ---------------------------------------------------------------------------------------------------------------
// Buttons

$("btn-retry-load").addEventListener("click", () => void start(lastStart.passage, undefined, lastStart.sessionId, lastStart.at, lastStart.afterPause));
$("btn-retry-mic").addEventListener("click", () => void start(lastStart.passage, undefined, lastStart.sessionId, lastStart.at, lastStart.afterPause));
// Pause, then ▶ continues the same session from where it stopped, or from the page swiped to since (browse.ts; inside
// the tap: iOS opens the microphone).
$("btn-stop").addEventListener("click", () => {
  if (switching) return;
  if (take) void stop();
  else if (document.body.dataset.view === "paused") {
    const r = reader, inView = r ? { page: r.current, first: r.firstOf(r.current), placed: r.placed } : null;
    const play = playFrom({ browseAt: null, browsePage: null, inView, view: "paused", active: activeSessionId && getSession(activeSessionId) ? activeSessionId : null, latest: null, pausedAt: lastStart.at ?? null });
    if (!play.fresh) void start(undefined, undefined, play.session, play.at, play.afterPause);
  }
});
$("btn-notes").addEventListener("click", () => { closeCheckMenu(document); toggleNotes(document); });
$("btn-notes-close").addEventListener("click", () => toggleNotes(document));
// Pocket mode (the user's request, 2026-12-13: back in the player): a black screen while the recitation goes on.
$("btn-pocket").addEventListener("click", () => {
  const t = take;
  if (!t || t.pocket) return;
  t.pocket = enterPocket(document.body, { onExit: () => (t.pocket = null) });
});
// Tilawati: the index (src/mushaf-index.ts), from the top of reading mode and from the bar (it covers the bar, so no tab is marked). A place chosen
// opens there in reading mode (a recitation under way is saved and ended first); ▶ then recites from it (browse.ts).
/** The place chosen in the index, while reading on from it. */
let browseAt: { index: number; surah: number; ayah: number; page: number } | null = null;
async function readAt(e: IndexEntry) {
  if (starting || switching) return;
  if (take) {
    switching = true;
    try {
      await stop(true);
    } finally {
      switching = false;
    }
  }
  // Not made yet (a slow first load): opened once it is, so ▶ doesn't take its first page for a swipe (review).
  const m = mushaf ?? (await mushafMade?.catch(() => null)) ?? null;
  if (starting || take) return; // a recitation began meanwhile
  browseAt = { index: e.index, surah: e.surah, ayah: e.ayah, page: m?.page(e.index) ?? e.page }; // as the reader numbers its pages
  openedFirst = true; // a first launch's al-Fatiha gives way to the place chosen
  closePages();
  show(homeView());
  m?.open(e.index);
}
let indexPromise: Promise<MushafIndex> | null = null;
function openIndex() {
  closeMenu();
  indexPromise ??= Promise.all([loadQuran(), fetch(dataUrl("/mushaf.json")).then((r) => r.json())]).then(([q, data]) => buildIndex(q, data));
  indexPromise.catch(() => (indexPromise = null));
  const pageEl = $("index-page");
  pageEl.hidden = false;
  document.body.classList.add("index-open");
  void indexPromise.then((idx) => renderIndex(pageEl, idx, (e) => {
    closeIndex();
    void readAt(e);
  }, "surahs", reader?.current), console.error);
}
function closeIndex() {
  $("index-page").hidden = true;
  document.body.classList.remove("index-open");
}
$("btn-index").addEventListener("click", openIndex);
// The reader: the place line (the surah's name) opens the index, in place of its icon (the user's request, 2026-12-15).
if (READER) {
  const place = $("place");
  place.setAttribute("role", "button");
  place.tabIndex = 0;
  place.setAttribute("aria-haspopup", "dialog");
  $("place").addEventListener("click", openIndex);
  place.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openIndex(); } });
}
$("tab-index").addEventListener("click", openIndex);
$("btn-index-close").addEventListener("click", closeIndex);
// ✕, listening or paused: the take is saved and reading mode left for the screen with the bar, where a new session is
// chosen (the user's request, 2026-12-08: no «+» while reciting).
$("btn-close").addEventListener("click", async () => {
  if (switching) return;
  if (take) await stop();
  if (!take) goHome(); // whatever view stop() left (goHome never interrupts a take starting)
});
$("btn-replay").addEventListener("click", () => void replay());

/** Tilawati: erases a session's saved mistakes, and the running take's if it is that session. */
function eraseSession(id: string) {
  clearMistakes(id);
  if (reviewAt?.session === id) reviewAt = null;
  const tk = take;
  if (!tk || tk.base.id !== id) return;
  tk.view.erase();
  tk.base = { ...tk.base, mistakes: [], warnings: [] };
  tk.seen.clear();
  saveTake(tk);
}

// Tilawati: erase the session's mistakes (saved ones and this take's), in two taps so a stray touch can't.
let eraseArmed = 0;
function disarmErase() {
  clearTimeout(eraseArmed);
  eraseArmed = 0;
  delete $("btn-erase").dataset.armed;
}
$("btn-erase").addEventListener("click", () => {
  const tk = take;
  if (switching) return;
  // Paused: the session's saved mistakes, in two taps too.
  if (!tk) {
    if (document.body.dataset.view !== "paused" || !activeSessionId || starting) return;
    if (!eraseArmed) {
      $("btn-erase").dataset.armed = "true";
      eraseArmed = window.setTimeout(disarmErase, 4000);
      return;
    }
    disarmErase();
    eraseSession(activeSessionId);
    mushaf?.clearMarks();
    mushaf?.past([], []);
    clearNotes(document);
    return;
  }
  const hint = $("hint");
  delete hint.dataset.tone;
  if (!tk.view.hasMistakes && !tk.base.mistakes.length && !tk.base.warnings.length) {
    hint.hidden = false;
    hint.textContent = t("No mistakes to erase in this session.", "لا أخطاء لمسحها في هذه الجلسة.", "Aucune erreur à effacer dans cette séance.");
    return;
  }
  if (!eraseArmed) {
    $("btn-erase").dataset.armed = "true";
    eraseArmed = window.setTimeout(disarmErase, 4000);
    hint.hidden = false;
    hint.textContent = t("Tap again to erase this session's mistakes.", "اضغط مجددًا لمسح أخطاء هذه الجلسة.", "Touchez encore pour effacer les erreurs de cette séance.");
    return;
  }
  disarmErase();
  eraseSession(tk.base.id);
  hint.hidden = false;
  hint.textContent = t("Mistakes erased. Carry on.", "مُسحت الأخطاء. تابع القراءة.", "Erreurs effacées. Continuez.");
});
$("btn-cancel").addEventListener("click", () => loadAbort?.abort());
window.addEventListener("pagehide", () => {
  if (take) saveTake(take);
  void take?.mic?.stop();
});
// Tilawati: a page restored from the back-forward cache comes back with its microphone stopped: end the take.
window.addEventListener("pageshow", (e) => {
  if (e.persisted && take) void stop();
});
// Tilawati: iOS may kill the app once it's in the background: save the sitting on the way out.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && take) saveTake(take);
});

// ---------------------------------------------------------------------------------------------------------------
// Tilawati: the beep, and the settings around it

const settings = loadSettings();
$<HTMLInputElement>("beep-volume").value = String(settings.volume);
// Tilawati: diagnostics: record what the model hears, and copy the report to send it.
function renderDiagnostics() {
  const n = loadReports().length;
  $<HTMLButtonElement>("btn-diag-copy").disabled = !n;
  $<HTMLButtonElement>("btn-diag-clear").disabled = !n;
  $("diag-count").textContent = n
    ? t(`Saved reports: ${n} (the latest recitations)`, `تقارير محفوظة: ${toArabicDigits(n)} (آخر التلاوات)`, `Rapports enregistrés : ${n} (les dernières récitations)`)
    : t("No reports yet.", "لا تقارير بعد.", "Pas encore de rapport.");
}
$<HTMLInputElement>("diag-on").checked = settings.diagnostics;
$("diag-on").addEventListener("change", () => {
  settings.diagnostics = $<HTMLInputElement>("diag-on").checked;
  saveSettings(settings);
});
$("btn-diag-copy").addEventListener("click", async () => {
  const text = fullReport(`${new Date().toISOString()} · ${navigator.userAgent}`);
  const box = $<HTMLTextAreaElement>("diag-text");
  try {
    await navigator.clipboard.writeText(text);
    box.hidden = true;
    $("diag-count").textContent = t("Report copied. Paste it in the conversation.", "نُسخ التقرير. الصقه في المحادثة.", "Rapport copié. Collez-le dans la conversation.");
  } catch {
    // No clipboard: the text, selected, to copy by hand.
    box.hidden = false;
    box.value = text;
    box.focus();
    box.select();
    $("diag-count").textContent = t("Couldn't copy it: copy the text from the box.", "تعذّر النسخ التلقائي: انسخ النص من المربع.", "Copie impossible : copiez le texte depuis la zone.");
  }
});
$("btn-diag-clear").addEventListener("click", () => {
  clearReports();
  $<HTMLTextAreaElement>("diag-text").hidden = true;
  renderDiagnostics();
});
renderDiagnostics();

// The sessions' backup (the user, 2026-12-16: a reinstall erased them): a file through the share sheet (Files, iCloud
// Drive…), or a download where there is none; read back in with a file picker. Nothing is sent anywhere.
const backupStatus = (text: string) => { $("backup-status").textContent = text; };
$("btn-backup").addEventListener("click", async () => {
  const now = Date.now(), text = exportSessions(now), n = (JSON.parse(text) as { sessions: unknown[] }).sessions.length;
  const file = new File([text], backupName(now), { type: "application/json" });
  const done = () => backupStatus(t(`Saved: ${n} sessions.`, `حُفظت الجلسات: ${toArabicDigits(n)}.`, `Enregistré : ${n} séances.`));
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return done(); }
  } catch (e) {
    if ((e as Error)?.name === "AbortError") return backupStatus(""); // the share sheet closed
  }
  // No share sheet (or it failed): a download is offered, which a home-screen app may not save, so it isn't reported
  // as saved (review, 2026-12-16).
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  backupStatus(t(
    `The file was offered as a download (${file.name}): check it is in Files before deleting the app.`,
    `عُرض الملف للتنزيل (${file.name}): تأكّد أنه في «الملفات» قبل حذف التطبيق.`,
    `Le fichier a été proposé au téléchargement (${file.name}) : vérifiez qu'il est dans Fichiers avant de supprimer l'app.`,
  ));
});
$("btn-restore").addEventListener("click", () => $<HTMLInputElement>("restore-file").click());
$("restore-file").addEventListener("change", async () => {
  const input = $<HTMLInputElement>("restore-file"), f = input.files?.[0];
  input.value = ""; // the same file can be chosen again
  if (!f) return;
  const text = await f.text();
  // A take writes its session from where its sitting began, over a newer copy restored meanwhile; one starting or
  // switching has already read it. Checked once the file is read, just before writing (reviews, 2026-12-16).
  if (take || starting || switching) return backupStatus(t("Restore your sessions once the recitation has ended.", "استرجع جلساتك بعد انتهاء التلاوة.", "Restaurez vos séances une fois la récitation terminée."));
  const r = importSessions(text);
  if (!r) return backupStatus(t("This file isn't a Tilawati sessions backup.", "هذا الملف ليس نسخة من جلسات تلاوتي.", "Ce fichier n'est pas une sauvegarde des séances de Tilawati."));
  if (!r.saved) return backupStatus(t("The phone couldn't keep them (its storage is full, or private browsing): nothing was restored.", "تعذّر حفظها على الهاتف (الذاكرة ممتلئة، أو تصفّح خاص): لم يُسترجع شيء.", "Le téléphone n'a pas pu les garder (stockage plein, ou navigation privée) : rien n'a été restauré."));
  markTab();
  backupStatus(r.added + r.updated
    ? t(`Restored: ${r.added} added, ${r.updated} updated.`, `استُرجعت الجلسات: ${toArabicDigits(r.added)} جديدة، و${toArabicDigits(r.updated)} محدَّثة.`, `Restauré : ${r.added} ajoutées, ${r.updated} mises à jour.`)
    : t("Nothing new in this file: your sessions are already here.", "لا جديد في هذا الملف: جلساتك موجودة.", "Rien de nouveau dans ce fichier : vos séances sont déjà là."));
});

// Experiment (the reader): light, dark, or as the phone.
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="theme"]')) {
  r.checked = r.value === settings.theme;
  r.addEventListener("change", () => {
    if (r.value !== "auto" && r.value !== "light" && r.value !== "dark") return;
    settings.theme = r.value;
    saveSettings(settings);
    applyTheme();
  });
}

// Experiment: the mushaf's font, each shown in a sample (the basmala). Applied by loading the page again (as the
// language): never during a recitation. The samples' files load when Settings opens.
{
  const list = $("font-list");
  const current = fontFor(storedFont(), RIWAYAH).id;
  for (const f of FONTS) {
    if (f.hafsOnly && RIWAYAH !== "hafs") continue;
    const label = document.createElement("label");
    label.className = "check font-choice";
    const input = document.createElement("input");
    input.type = "radio"; input.name = "font"; input.value = f.id; input.checked = f.id === current;
    const text = document.createElement("span");
    text.className = "font-text";
    const name = document.createElement("span");
    name.textContent = t(...f.name);
    const sample = document.createElement("span");
    sample.className = "font-sample"; sample.lang = "ar"; sample.dir = "rtl";
    sample.style.fontFamily = `"${f.family}", serif`;
    sample.textContent = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
    // The print page by page: offered only where its files are served (tools/fetch-qcf.py before the build).
    if (f.perPage && f.id !== current) {
      label.hidden = true;
      void fetch("/qcf/v1-codes.json", { method: "HEAD" }).then((r) => { label.hidden = !r.ok || !(r.headers.get("content-type") ?? "").includes("json"); }, () => {});
    }
    // Its sample is al-Fatiha's first ayah as page 1 prints it (its codes, its font).
    if (f.perPage) $("menu-settings").addEventListener("click", () => void fetch("/qcf/v1-codes.json").then((r) => (r.ok ? r.json() : null)).then((codes: Record<string, string[]> | null) => {
      const first = codes?.["1:1"];
      if (!first) return;
      const { family, url } = pageFont(1);
      if (![...document.fonts].some((x) => x.family.includes(family))) document.fonts.add(new FontFace(family, `url(${url})`));
      sample.style.fontFamily = family; // one word: no quotes needed
      sample.style.fontSize = "32px"; // its glyphs are drawn small
      sample.textContent = first.join(" ");
    }, () => {}), { once: true });
    text.append(name, sample);
    label.append(input, text);
    list.append(label);
    input.addEventListener("change", () => {
      if (take || starting || switching) {
        for (const o of list.querySelectorAll<HTMLInputElement>("input")) o.checked = o.value === current;
        $("font-note").hidden = false;
        return;
      }
      chooseFont(f.id);
      if (f.id !== current) location.reload();
    });
  }
  $("menu-settings").addEventListener("click", () => { for (const f of FONTS) registerQuranFont(f); });
  // The Quran in the app's own text (the notes, the index) in the same font as the mushaf.
  const chosen = fontFor(storedFont(), RIWAYAH);
  const css = appQuranFont(chosen);
  if (css) { registerQuranFont(chosen); document.documentElement.style.setProperty("--quran", css); }
}

// Tilawati: the interface's language. Applied by loading the page again: never during a recitation.
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="lang"]')) {
  r.checked = r.value === LANG;
  // A click, not a change: tapping the language already shown (guessed from the browser) makes it the choice.
  r.addEventListener("click", () => {
    if (!isLang(r.value)) return;
    if (take || starting || switching) {
      for (const o of document.querySelectorAll<HTMLInputElement>('input[name="lang"]')) o.checked = o.value === LANG;
      $("lang-note").hidden = false;
      return;
    }
    $("lang-note").hidden = true;
    settings.lang = r.value;
    saveSettings(settings);
    if (r.value !== LANG) location.reload();
  });
}
// The welcome again, from About. Another mushaf chosen there is applied as in Settings: never during a recitation.
$("btn-welcome").addEventListener("click", () => openWelcome(document, {
  reload: () => location.reload(),
  busy: () => !!(take || starting || switching),
}));
// Two mushafs: Hafs or Warsh (src/riwayah.ts). Applied by loading the page again: never during a recitation.
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="riwayah"]')) {
  r.checked = r.value === RIWAYAH;
  r.addEventListener("click", () => {
    if (!isRiwayah(r.value)) return;
    if (take || starting || switching) {
      for (const o of document.querySelectorAll<HTMLInputElement>('input[name="riwayah"]')) o.checked = o.value === RIWAYAH;
      $("riwayah-wait").hidden = false;
      return;
    }
    $("riwayah-wait").hidden = true;
    chooseRiwayah(r.value);
    if (r.value !== RIWAYAH) location.reload();
  });
}
$("beep-volume").addEventListener("change", () => {
  settings.volume = Number($<HTMLInputElement>("beep-volume").value);
  saveSettings(settings);
});

/**
 * Call inside a tap: iOS only lets a context play if it was created or resumed in a user gesture. A new one each
 * time, closed when its take ends (closeLater): on iOS, a context kept from the take before left the next take's
 * microphone silent (only the first take after opening the app heard anything).
 */
function beepContext(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  try {
    const ctx = new AudioContext();
    void ctx.resume().catch(() => {});
    return ctx;
  } catch (e) {
    console.error(e); // too many contexts open (iOS): no beep, the take still runs
    return null;
  }
}

/** Closes a beep's context once its last beep has played. */
function closeLater(ctx: AudioContext | null) {
  if (ctx) setTimeout(() => void ctx.close().catch(() => {}), 1000);
}

function mistakeBeep() {
  const ctx = take?.audio ?? null;
  debugLog(`beep: ${settings.beepOn ? "on" : "off"}, context ${ctx?.state ?? "none"}`);
  if (settings.beepOn && settings.checkOn && ctx) beep(ctx, { volume: settings.volume });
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
  closeLater(ctx);
});

$("btn-hifz").addEventListener("click", () => {
  settings.hideWords = !settings.hideWords;
  saveSettings(settings);
  applyHifz();
  if (!take || take.view.isHolding) return; // the "go back to the mistake" hint stays
  $("hint").hidden = false;
  delete $("hint").dataset.tone;
  $("hint").textContent = settings.hideWords
    ? t("Hifz mode: each word appears as you recite it.", "وضع الحفظ: تظهر كل كلمة حين تقرؤها.", "Mode hifz : chaque mot apparaît quand vous le récitez.")
    : t("All the words are shown.", "الكلمات كلها ظاهرة.", "Tous les mots sont affichés.");
});

// The checking button: checking the mistakes, the beep, stopping at a mistake, and the orange warnings (Hafs: the
// harakat choice; Warsh: the madd timing; Qalun has none, so no switch). Set only here (Settings no longer repeats them).
const checkChoice = {
  get checkOn() { return settings.checkOn; }, set checkOn(v: boolean) { settings.checkOn = v; },
  get beepOn() { return settings.beepOn; }, set beepOn(v: boolean) { settings.beepOn = v; },
  get onMistake() { return settings.onMistake; }, set onMistake(v: "stop" | "continue") { settings.onMistake = v; },
  get orangeOn() { return orangeOn(); },
  set orangeOn(v: boolean) {
    if (WARSH) settings.maddWarn = v;
    else settings.harakat = v;
    if (!WARSH && v) void loadReference().catch(() => {}); // ready before the next take
  },
};
if (KFGQPC && !WARSH) {
  $("check-orange").closest("label")?.setAttribute("hidden", "");
  // Settings' hint names only what Qalun's menu has (no tajweed notes).
  delete $("settings-hint").dataset.i18n; // its own text, in the chosen language, not the shared one
  $("settings-hint").textContent = t("Checking mistakes, the beep and stopping at a mistake: from the ✓ button while reciting.", "تصحيح الأخطاء والصفّارة والتوقّف عند الخطأ: من زرّ ✓ أثناء التلاوة.", "Correction des erreurs, bip et arrêt à l'erreur : depuis le bouton ✓ pendant la récitation.");
}
bindCheckMenu(document, checkChoice, () => {
  saveSettings(settings);
  take?.view.checkingChanged();
});

// ---------------------------------------------------------------------------------------------------------------
// Tilawati: sessions, and the pages the bottom bar opens (new session, sessions, settings).

function sessionsDeps(quran: QuranText): SessionsDeps {
  return {
    runLabel: (r) => { const [from, to] = [ayahNumber(r.surah, r.from), ayahNumber(r.surah, r.to)]; return `${surahLabel(quran.get(ayahKey(r.surah, r.from)), r.surah)} ${num(from)}${to !== from ? `–${num(to)}` : ""}`; },
    wordText: (m) => quran.get(ayahKey(m.surah, m.ayah))?.words[displayIndex(m.surah, m.ayah, m.word)] ?? "",
    ruleLabel,
    mistakeLabel: (c) => (Object.hasOwn(WARNING_LABELS, c) ? WARNING_LABELS[c] : null) ?? (c === "left_place" ? t("Went to another place", "انتقال إلى موضع آخر", "Passage à un autre endroit") : (EXPLAIN as Record<string, { label: string } | undefined>)[c]?.label ?? c),
    onResume: (id) => startFresh(id),
    onReview: (id, m) => void review(id, m),
    onErase: eraseSession,
    hasLiveMistakes: (id) => !!take && take.base.id === id && take.view.hasMistakes,
  };
}

/** Tilawati: how the harakat warnings read (see harakat.ts). */
const WARNING_LABELS: Record<string, string> = {
  haraka: t("A different vowel inside the word", "حركة مختلفة داخل الكلمة", "Une haraka différente dans le mot"),
  madd: t("A madd said short", "مدّ قصير", "Un madd trop court"),
  added: t("A madd that isn't there", "مدّ زائد", "Un madd ajouté"),
  leen: t("Leen madd said short", "مدّ اللين قصير", "Madd lin trop court"),
  munfasil: t("Separated madds said short", "المدّ المنفصل قصير", "Madd munfasil trop court"),
};

/** Tilawati: what the madd warnings mean (madd-check.ts). */
const WARNING_TEXTS: Record<string, string> = {
  leen: t("Warsh lengthens a leen before a hamza (as in shay'in) to 4 or 6 counts.", "يمدّ ورش اللين قبل الهمز (شَيْءٍ) أربع حركات أو ستًّا.", "Warsh allonge le lin devant une hamza (comme dans shay'in) à 4 ou 6 temps."),
  munfasil: t("Across this recitation, the separated madds (as in bimā unzila) were held shorter than Warsh's 6 counts, closer to Hafs's 4-5.", "في هذه القراءة كانت المدود المنفصلة (بِمَا أُنزِلَ) أقصر من ستّ حركات ورش، أقرب إلى أربع حفص أو خمسه.", "Dans cette récitation, les madds munfasil (comme dans bimā unzila) étaient plus courts que les 6 temps de Warsh, plus proches des 4-5 de Hafs."),
};

/** Tilawati: the mistake being looked at from the sessions list: reading mode opens on its page. */
let reviewAt: (SavedMistake & { session: string }) | null = null;

/** Tilawati: opens a session in reading mode on one of its mistakes. A recitation under way is saved and ended. */
async function review(id: string, m: SavedMistake) {
  if (starting || switching) return;
  switching = true;
  try {
    if (take) await stop(true);
  } finally {
    switching = false;
  }
  activeSessionId = id; // ▶ then continues this session
  reviewAt = { ...m, session: id };
  browseAt = null;
  closePages();
  show("ready");
}

/** Where the app opens: reading mode on the latest session, or the home page on a first launch. */
const homeView = (): View => (loadSessions().length ? "ready" : "idle");

/**
 * Reading mode on the current session (the one ▶ continues), or the latest: the page where it stopped (or the
 * mistake opened from the list), its ayahs in green, its mistakes in red, and the surah and ayah on the line above.
 */
function previewSession() {
  const latest = (activeSessionId && getSession(activeSessionId)) || loadSessions()[0];
  if (!latest) return;
  // The mistake opened from the list, while the session still has it (it may have been erased or deleted since).
  const at = reviewAt?.session === latest.id && [...latest.mistakes, ...latest.warnings].some((x) => x.surah === reviewAt!.surah && x.ayah === reviewAt!.ayah && x.word === reviewAt!.word) ? reviewAt : null;
  const browsed = at ? null : browseAt;
  const here = at ?? browsed ?? latest.last ?? (() => { const [s, a] = (latest.ayahs.at(-1) ?? "1:1").split(":").map(Number); return { surah: s, ayah: a }; })();
  void loadQuran().then((q) => {
    if (document.body.dataset.view !== "ready") return;
    const place = `${surahLabel(q.get(ayahKey(here.surah, here.ayah)), here.surah)} ${ayahKey(here.surah, ayahNumber(here.surah, here.ayah))}`;
    const word = at ? q.get(ayahKey(at.surah, at.ayah))?.words[displayIndex(at.surah, at.ayah, at.word)] : undefined;
    $("place").textContent = at ? `${place} · ${word ? `«${word}» ` : ""}${sessionsDeps(q).mistakeLabel(at.errorClass)}` : place;
    const m = mushaf;
    if (!m) return;
    m.setText(q);
    m.past(latest.mistakes.map(wordKey), latest.warnings.map(wordKey));
    const first = m.index(here.surah, here.ayah);
    const ayahs = latest.ayahs.map((k) => { const [s, a] = k.split(":").map(Number); return m.index(s, a); });
    // Read on from a place chosen in the index: the session's green stays, the page stays where the reader is.
    if (browsed) return m.lit(ayahs, false);
    m.lit([first, ...ayahs.filter((i) => i !== first)]);
  }, () => {});
}

type Page = "sessions" | "settings" | "about" | "mushafs";
let page: Page | null = null;

function openPage(p: Page) {
  page = p;
  for (const x of ["sessions", "settings", "about", "mushafs"] as const) $(`${x}-page`).hidden = x !== p;
  document.body.classList.add("sessions-open");
  if (p === "sessions") void loadQuran().then((q) => renderSessions($("sessions-list"), sessionsDeps(q)), console.error);
  if (p === "settings" && !take) $("lang-note").hidden = true; // the recitation it waited for is over
  markTab();
}

/** Back to what's under the pages: the recitation views. Sessions may have changed (renamed, deleted). */
function closePages() {
  closeIndex();
  if (!page) return;
  page = null;
  for (const x of ["sessions", "settings", "about", "mushafs"] as const) $(`${x}-page`).hidden = true;
  document.body.classList.remove("sessions-open");
  const view = document.body.dataset.view as View;
  if (view === "idle" || view === "ready") show(homeView());
  else markTab();
}

/** Home: reading mode (or the first-launch page), with any page closed. Never interrupts a recitation. */
function goHome() {
  closeIndex();
  const view = document.body.dataset.view as View;
  page = null;
  for (const x of ["sessions", "settings", "about", "mushafs"] as const) $(`${x}-page`).hidden = true;
  document.body.classList.remove("sessions-open");
  if (view === "listening" || view === "loading" || view === "mic-pending" || starting) return markTab();
  show(homeView());
}

/** The bar's current tab (the sessions have their own; the mushafs, settings and about live under "more"), and ▶'s label: continue a session, or start a first one. */
function markTab() {
  // No page open and not reciting: the mushaf is being read (reading mode, or the first-launch page).
  const reading = !page && ["idle", "ready"].includes(document.body.dataset.view ?? "");
  const current = page === "settings" || page === "about" || page === "mushafs" ? "more" : page ?? (reading ? "reading" : null);
  document.getElementById("tab-play-label")!.textContent = loadSessions().length ? t("Continue", "تابِع", "Continuer") : t("Start", "ابدأ", "Commencer");
  for (const t of ["reading", "sessions", "more"]) {
    const b = document.getElementById(`tab-${t}`);
    if (!b) continue;
    if (t === current) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
}

// ▶ recites from the place chosen in the index, or continues the session just recited, or the latest one; on a first
// launch it starts one (browse.ts).
$("tab-play").addEventListener("click", () => {
  closeMenu();
  const view = document.body.dataset.view ?? "";
  const r = reader, inView = r ? { page: r.current, first: r.firstOf(r.current), placed: r.placed } : null;
  const play = playFrom({ browseAt: browseAt?.index ?? null, browsePage: browseAt?.page ?? null, inView, view, active: activeSessionId && getSession(activeSessionId) ? activeSessionId : null, latest: loadSessions()[0]?.id ?? null, pausedAt: lastStart.at ?? null });
  if (play.fresh) return startFresh(null, play.at); // inside the tap: iOS opens the microphone
  closePages();
  void start(undefined, undefined, play.session, play.at, play.afterPause); // inside the tap: iOS opens the microphone
});
// «جلسة جديدة», at the top of the sessions page, starts a new session at once, straight on the mushaf: Tilawa finds
// the place from the recitation.
$("btn-new-session").addEventListener("click", () => startFresh());
$("tab-sessions").addEventListener("click", () => { closeMenu(); openPage("sessions"); });

// "More": a small menu above the bar, with the mushafs, the settings and about.
function closeMenu() {
  $("more-menu").hidden = true;
  $("tab-more").setAttribute("aria-expanded", "false");
}
$("tab-more").addEventListener("click", (e) => {
  e.stopPropagation();
  closeCheckMenu(document); // one pop-up at a time
  const open = $("more-menu").hidden;
  $("more-menu").hidden = !open;
  $("tab-more").setAttribute("aria-expanded", String(open));
});
$("tab-reading").addEventListener("click", () => { closeMenu(); goHome(); });
$("menu-settings").addEventListener("click", () => { closeMenu(); openPage("settings"); });
$("menu-about").addEventListener("click", () => { closeMenu(); openPage("about"); });
$("menu-mushafs").addEventListener("click", () => { closeMenu(); openPage("mushafs"); });
// «ثبّت التطبيق»: the steps at any time, on a phone's browser (not in the app already).
$("menu-install").hidden = !canInstall();
$("menu-install").addEventListener("click", () => { closeMenu(); showInstallSheet(); });
$("menu-riwayat").addEventListener("click", closeMenu); // the link opens Riwayat in a new tab

// The test bench: the sensitivity panel at the bottom of Settings (src/tune.ts).
if (TUNABLE) {
  $("tune-card").hidden = false;
  // A setting saved: reload so it applies (the engine reads its settings once, as it loads), back at that setting.
  const BACK_TO = "tilawati-tune-open";
  renderTune($("tune-card"), { values: readTune(), save: saveTune, reload: (key) => { sessionStorage.setItem(BACK_TO, key); location.reload(); } });
  const back = sessionStorage.getItem(BACK_TO);
  if (back !== null) {
    sessionStorage.removeItem(BACK_TO);
    openPage("settings");
    const row = back ? document.querySelector(`.tune-row[data-row="${CSS.escape(back)}"]`) : null;
    requestAnimationFrame(() => (row ?? $("tune-card")).scrollIntoView({ block: "center" }));
  }
}

// Feedback: GitHub's issue forms, the build and the system filled in (src/feedback.ts).
{
  const system = systemName(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  $<HTMLAnchorElement>("feedback-feature").href = feedbackUrl("feature", __BUILD__, system);
  $<HTMLAnchorElement>("feedback-bug").href = feedbackUrl("bug", __BUILD__, system);
}

// Share the app: the system share sheet where there is one (iPhone, Android), the link copied otherwise.
$("btn-share").addEventListener("click", async () => {
  const data = {
    title: t("تلاوتي · Tilawati", "تلاوتي", "تلاوتي · Tilawati"),
    text: t(
      "تلاوتي Tilawati: recite the Quran from memory; it follows you word by word and tells you when you slip.",
      "تلاوتي: اقرأ القرآن من حفظك، ويتابعك كلمةً كلمة وينبّهك عند الخطأ.",
      "تلاوتي Tilawati : récitez le Coran de mémoire ; il vous suit mot à mot et vous signale les erreurs.",
    ),
    url: location.origin + "/",
  };
  try {
    if (navigator.share) return await navigator.share(data);
    await navigator.clipboard.writeText(data.url);
    $("share-note").hidden = false;
    setTimeout(() => ($("share-note").hidden = true), 3000);
  } catch {
    /* cancelled */
  }
});
document.addEventListener("click", (e) => {
  if (!$("more-menu").hidden && !(e.target as Element).closest?.(".tab-more-wrap")) closeMenu();
});

show(homeView());

// Tilawati: invite to add the app to the home screen (iOS: the steps; Android: the browser's prompt).
offerInstall();
