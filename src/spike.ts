// Phase 1 spike: answers R1–R4 of the design spec on the iPhone. Throwaway UI; beep, wakelock and pocket
// are kept for the MVP.
import type { CheckerEvent, EngineEvent, TilawaSession } from "@tilawa/core";
import type { Microphone, PreparedMicrophone, Tilawa } from "@tilawa/core/web";
import { beep } from "./feedback/beep";
import { enterPocket, type Pocket } from "./pocket";
import { keepAwake, type Awake } from "./wakelock";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------------------------------------------------------------------------------------------------------
// Liveness log, kept in localStorage so a 30-minute pocket session can be checked afterwards.

const LOG_KEY = "tilawati-spike-log";
const BUCKETS_KEY = "tilawati-spike-buckets";
const BUCKET_MS = 10_000;

let lines: string[] = JSON.parse(localStorage.getItem(LOG_KEY) ?? "[]");
let buckets: number[] = JSON.parse(localStorage.getItem(BUCKETS_KEY) ?? "[]");
let bucketStart = 0;
let bucketCount = 0;
let bucketTimer: ReturnType<typeof setInterval> | undefined;

function log(msg: string) {
  const line = `${new Date().toLocaleTimeString("en-GB")} ${msg}`;
  lines.push(line);
  if (lines.length > 500) lines = lines.slice(-500);
  localStorage.setItem(LOG_KEY, JSON.stringify(lines));
  $("log").textContent = lines.slice().reverse().join("\n");
}

function renderBuckets() {
  $("buckets").replaceChildren(
    ...buckets.map((n) => {
      const s = document.createElement("span");
      s.textContent = String(n);
      if (n === 0) s.className = "zero";
      else if (n < 250) s.className = "low";
      return s;
    }),
  );
}

// Closes 10 s buckets on a timer: if the page is frozen, the timer stops too, and the next bucket
// shows the gap as the wall-clock time skipped.
function startBuckets() {
  bucketStart = Date.now();
  bucketCount = 0;
  bucketTimer = setInterval(() => {
    const now = Date.now();
    const elapsed = now - bucketStart;
    const missed = Math.floor(elapsed / BUCKET_MS) - 1;
    if (missed > 0) {
      log(`gap: page was frozen for ~${Math.round((missed * BUCKET_MS) / 1000)} s`);
      for (let i = 0; i < missed; i++) buckets.push(0);
    }
    buckets.push(bucketCount);
    if (buckets.length > 400) buckets = buckets.slice(-400);
    localStorage.setItem(BUCKETS_KEY, JSON.stringify(buckets));
    bucketStart = now;
    bucketCount = 0;
    renderBuckets();
  }, BUCKET_MS);
}

function stopBuckets() {
  clearInterval(bucketTimer);
  bucketTimer = undefined;
}

// ---------------------------------------------------------------------------------------------------------
// Settings

const volume = () => Number($<HTMLInputElement>("volume").value);
const mode = () => (document.querySelector<HTMLInputElement>('input[name="mode"]:checked')!.value as "free" | "passage");

document.querySelectorAll<HTMLInputElement>('input[name="mode"]').forEach((r) =>
  r.addEventListener("change", () => ($("passage").hidden = mode() !== "passage")),
);

// ---------------------------------------------------------------------------------------------------------
// Engine

let tilawaPromise: Promise<Tilawa> | null = null;
let loadMs = 0;

function loadTilawa(): Promise<Tilawa> {
  if (tilawaPromise) return tilawaPromise;
  const t0 = performance.now();
  tilawaPromise = import("@tilawa/core/web")
    .then((web) =>
      web.createTilawa({
        onProgress: (p) => {
          const where = p.fromCache ? "من الجهاز" : "تنزيل";
          $("status").textContent = `تحميل (${p.stage}، ${where})… ${Math.floor(p.fraction * 100)}%`;
        },
      }),
    )
    .then((t) => {
      loadMs = Math.round(performance.now() - t0);
      const m = t.model;
      log(`model ${m.id} tier=${m.tier} backend=${m.backend} loaded in ${loadMs} ms`);
      if (m.fallbacks?.length) log(`fallbacks: ${JSON.stringify(m.fallbacks)}`);
      return t;
    });
  tilawaPromise.catch((e) => {
    tilawaPromise = null;
    log(`load error: ${e}`);
  });
  return tilawaPromise;
}

// ---------------------------------------------------------------------------------------------------------
// Session

interface Current {
  session: TilawaSession;
  mic: Microphone | null;
  context: AudioContext;
  awake: Awake | null;
  pocket: Pocket | null;
  suspectedAt: Map<string, number>;
}
let current: Current | null = null;

function onEvent(e: EngineEvent) {
  if (!current) return;
  if (e.type === "position") {
    const top = e.observed[0];
    if (e.state === "locked" && top) $("place").textContent = `${top.word.surah}:${top.word.ayah} — كلمة ${top.word.word + 1}`;
    else if (e.state === "lost") $("place").textContent = "ضاع الموضع…";
    $("status").textContent = `يستمع — ${e.state}`;
  } else if (e.type === "checker") {
    onChecker(e);
  }
}

function onChecker(e: CheckerEvent) {
  const c = current!;
  const where = `${e.location.surah}:${e.location.ayah}:${e.location.word + 1}`;
  if (e.state === "suspected") {
    c.suspectedAt.set(e.id, performance.now());
  } else if (e.state === "confirmed") {
    beep(c.context, { volume: volume() });
    const since = c.suspectedAt.get(e.id);
    const latency = since === undefined ? "?" : `${Math.round(performance.now() - since)} ms`;
    log(`mistake ${e.errorClass} at ${where} (suspected→confirmed ${latency})`);
    const li = document.createElement("li");
    li.dataset.id = e.id;
    li.textContent = `${e.errorClass} — ${where}`;
    $("mistakes").append(li);
  } else if (e.state === "resolved") {
    log(`self-corrected ${where}`);
    $("mistakes").querySelector(`[data-id="${CSS.escape(e.id)}"]`)?.remove();
  }
}

async function start() {
  // Before any await: iOS Safari only allows audio created or resumed inside the tap.
  let prepared = prepareMicNow();
  if (!prepared) return void ($("status").textContent = "لا يوجد ميكروفون في هذا المتصفح");

  setButtons("loading");
  try {
    const tilawa = await loadTilawa();
    const policy = { confirm: $<HTMLSelectElement>("confirm").value === "next-word" ? ({ after: "next-word" } as const) : ({ after: "delay", ms: 2500 } as const) };
    const session =
      mode() === "passage"
        ? tilawa.startMemorization(
            { surah: Number($<HTMLInputElement>("surah").value), fromAyah: Number($<HTMLInputElement>("from").value), toAyah: Number($<HTMLInputElement>("to").value) },
            policy,
          )
        : tilawa.startFreeRecitation(policy);
    current = { session, mic: null, context: prepared.context, awake: null, pocket: null, suspectedAt: new Map() };
    session.subscribe(onEvent);
    current.mic = await tilawa.listen(session, { prepared, onLevel: () => bucketCount++ });
    prepared = null;
    startBuckets();
    log(`listening (${mode()}, confirm=${policy.confirm.after})`);
    $("status").textContent = "يستمع — اقرأ";
    setButtons("listening");
  } catch (e) {
    prepared?.release();
    log(`start error: ${(e as Error).name} ${(e as Error).message}`);
    $("status").textContent = `خطأ: ${(e as Error).message}`;
    await stop();
  }
}

// prepareMicrophone() is in the SDK chunk, which may not be loaded yet at the first tap; the same few lines
// (as Tilawa's demo does in src/lib/mic.ts) run synchronously here.
function prepareMicNow(): PreparedMicrophone | null {
  if (typeof AudioContext === "undefined" || !navigator.mediaDevices?.getUserMedia) return null;
  const context = new AudioContext();
  void context.resume().catch(() => {});
  const stream = navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  stream.catch(() => {});
  let released = false;
  return {
    context,
    stream,
    release() {
      if (released) return;
      released = true;
      void stream.then((s) => s.getTracks().forEach((t) => t.stop()), () => {});
      void context.close().catch(() => {});
    },
  };
}

async function stop() {
  const c = current;
  current = null;
  stopBuckets();
  if (c) {
    c.pocket?.exit();
    c.awake?.release();
    try {
      await c.mic?.stop();
      const mistakes = c.session.mistakes();
      log(`stopped: ${mistakes.length} mistake(s)`);
    } catch (e) {
      log(`stop error: ${e}`);
    }
  }
  $("status").textContent = "متوقف";
  setButtons("idle");
}

function pocket() {
  const c = current;
  if (!c || c.pocket) return;
  c.awake = keepAwake((s) => log(`wake lock: ${s}`));
  c.pocket = enterPocket(document.body, {
    onExit: () => {
      log("pocket mode: exit");
      c.awake?.release();
      c.awake = null;
      c.pocket = null;
    },
  });
  log("pocket mode: enter");
}

function setButtons(state: "idle" | "loading" | "listening") {
  $<HTMLButtonElement>("start").disabled = state !== "idle";
  $<HTMLButtonElement>("stop").disabled = state !== "listening";
  $<HTMLButtonElement>("pocket").disabled = state !== "listening";
}

// A beep needs a running context; outside a session, make one inside the tap.
let testContext: AudioContext | null = null;
function testBeep() {
  const ctx = current?.context ?? (testContext ??= new AudioContext());
  beep(ctx, { volume: volume() });
}

document.addEventListener("visibilitychange", () => log(`page ${document.visibilityState}`));
window.addEventListener("pagehide", () => log("pagehide"));

$("start").addEventListener("click", () => void start());
$("stop").addEventListener("click", () => void stop());
$("pocket").addEventListener("click", pocket);
$("test-beep").addEventListener("click", testBeep);
$("clear-log").addEventListener("click", () => {
  lines = [];
  buckets = [];
  localStorage.removeItem(LOG_KEY);
  localStorage.removeItem(BUCKETS_KEY);
  $("log").textContent = "";
  renderBuckets();
});

$("log").textContent = lines.slice().reverse().join("\n");
renderBuckets();
// Warm the SDK chunk and model early so the first Start is quick.
void loadTilawa().then(() => ($("status").textContent = "جاهز"), () => {});
