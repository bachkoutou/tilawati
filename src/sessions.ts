/**
 * Sessions: one ongoing piece of recitation, possibly over several sittings. Kept on the device only
 * (localStorage), never sent anywhere. Each belongs to a mushaf (src/riwayah.ts): the app lists and opens only the
 * chosen one's, so a Warsh session never resumes on Hafs's numbering, or the reverse.
 */
import { isRiwayah, RIWAYAH, type Riwayah } from "./riwayah";

export interface Place {
  surah: number;
  ayah: number;
  /** 1-based reference word, as Tilawa reports it. */
  word: number;
}

export interface SavedMistake extends Place {
  errorClass: string;
  /** What the word should have been, and what was heard instead: the model's sounds (src/readable.ts shows them). */
  expected?: string;
  heard?: string;
  /** For a Hafs reading: the rule that makes the difference (naql, ibdal, farsh…). */
  rule?: string;
  /** When it was saved (ms since epoch). */
  at: number;
}

export interface SessionRecord {
  id: string;
  /** The mushaf it was recited on. Sessions saved before there were two: Hafs. */
  riwayah: Riwayah;
  /** Empty: the page names it by its date. */
  name: string;
  createdAt: number;
  updatedAt: number;
  /** Time spent reciting, over all sittings. */
  seconds: number;
  /** "surah:ayah", in the order first recited. */
  ayahs: string[];
  /** Where the reciter last was. */
  last: Place | null;
  mistakes: SavedMistake[];
  /** Harakat and madd warnings (experimental): errorClass "haraka" or "madd". Once per word and kind. */
  warnings: SavedMistake[];
}

/** One sitting so far: what a take has gathered. */
export interface Sitting {
  ayahs: { surah: number; ayah: number }[];
  mistakes: { errorClass: string; location: Place; expected?: string; heard?: string; rule?: string; at?: number }[];
  warnings?: { errorClass: string; location: Place; expected?: string; heard?: string; at?: number }[];
  last: Place | null;
  seconds: number;
}

const KEY = "tilawati-sessions";

let counter = 0;
export function newSession(now: number): SessionRecord {
  const id = `${now.toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return { id, riwayah: RIWAYAH, name: "", createdAt: now, updatedAt: now, seconds: 0, ayahs: [], last: null, mistakes: [], warnings: [] };
}

/**
 * The session as it stands after this sitting. Pure: called with the session as it was when the sitting began,
 * so saving the growing sitting again and again never counts anything twice.
 */
export function applySitting(base: SessionRecord, s: Sitting, now: number): SessionRecord {
  const ayahs = [...base.ayahs];
  const seen = new Set(ayahs);
  for (const a of s.ayahs) {
    const k = `${a.surah}:${a.ayah}`;
    if (!seen.has(k)) { seen.add(k); ayahs.push(k); }
  }
  const mistakes = [
    ...base.mistakes,
    ...s.mistakes.map((m) => ({
      surah: m.location.surah,
      ayah: m.location.ayah,
      word: m.location.word,
      errorClass: m.errorClass,
      ...(m.expected !== undefined ? { expected: m.expected } : {}),
      ...(m.heard !== undefined ? { heard: m.heard } : {}),
      ...(m.rule !== undefined ? { rule: m.rule } : {}),
      at: m.at ?? now,
    })),
  ];
  const warnings = [...base.warnings];
  const warned = new Set(warnings.map((w) => `${w.surah}:${w.ayah}:${w.word}:${w.errorClass}`));
  for (const w of s.warnings ?? []) {
    const k = `${w.location.surah}:${w.location.ayah}:${w.location.word}:${w.errorClass}`;
    if (warned.has(k)) continue;
    warned.add(k);
    warnings.push({
      surah: w.location.surah, ayah: w.location.ayah, word: w.location.word, errorClass: w.errorClass,
      ...(w.expected !== undefined ? { expected: w.expected } : {}), ...(w.heard !== undefined ? { heard: w.heard } : {}),
      at: w.at ?? now,
    });
  }
  return {
    ...base,
    updatedAt: now,
    seconds: base.seconds + Math.max(0, Math.round(s.seconds)),
    ayahs,
    last: s.last ? { surah: s.last.surah, ayah: s.last.ayah, word: s.last.word } : base.last,
    mistakes,
    warnings,
  };
}

const isPlace = (p: unknown): p is Place =>
  !!p && typeof p === "object" && ["surah", "ayah", "word"].every((k) => typeof (p as Record<string, unknown>)[k] === "number");

function valid(r: unknown): r is SessionRecord {
  if (!r || typeof r !== "object") return false;
  const s = r as Record<string, unknown>;
  return (
    typeof s.id === "string" && typeof s.name === "string" && typeof s.createdAt === "number" &&
    typeof s.updatedAt === "number" && typeof s.seconds === "number" && Array.isArray(s.ayahs) &&
    s.ayahs.every((a) => typeof a === "string") && (s.last === null || isPlace(s.last)) &&
    Array.isArray(s.mistakes) && s.mistakes.every((m) => isPlace(m) && typeof (m as SavedMistake).errorClass === "string")
  );
}

function readAll(): SessionRecord[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    // Sessions saved before warnings existed have none; a broken warning is dropped, never the session.
    return Array.isArray(raw)
      ? raw.filter(valid).map((s) => ({ ...s, riwayah: isRiwayah(s.riwayah) ? s.riwayah : "hafs", warnings: Array.isArray(s.warnings) ? s.warnings.filter((m) => isPlace(m) && typeof m.errorClass === "string") : [] }))
      : [];
  } catch {
    return [];
  }
}

/** Whether the phone kept them (a restore says so, review 2026-12-16). */
function writeAll(all: SessionRecord[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
    return true;
  } catch {
    // Full: sessions come first, so diagnostics reports (see diagnostics.ts) make room, then one more try.
    try {
      localStorage.removeItem("tilawati-diagnostics");
      localStorage.setItem(KEY, JSON.stringify(all));
      return true;
    } catch {
      /* private mode or still full: the session lives on in memory for this take */
      return false;
    }
  }
}

/** The chosen mushaf's sessions, most recently used first. */
export function loadSessions(): SessionRecord[] {
  return readAll().filter((s) => s.riwayah === RIWAYAH).sort((a, b) => b.updatedAt - a.updatedAt);
}

// The reciter's own order of the list (the user's request, 2026-12-13), per mushaf: ids, top first. Kept as set:
// continuing a session doesn't move it. Sessions not in it (new ones) come first, most recent first.
const orderKey = (r: Riwayah = RIWAYAH) => `tilawati-session-order-${r}`;

function readOrder(r: Riwayah = RIWAYAH): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(orderKey(r)) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function setSessionOrder(ids: string[], r: Riwayah = RIWAYAH): void {
  try {
    localStorage.setItem(orderKey(r), JSON.stringify(ids));
  } catch {
    /* full or private mode: the order lasts until the page closes */
  }
}

/** The chosen mushaf's sessions as the list shows them: the reciter's order, new ones on top. */
export function listedSessions(): SessionRecord[] {
  const all = loadSessions(), order = readOrder();
  if (!order.length) return all;
  const pos = new Map(order.map((id, i) => [id, i]));
  return [...all.filter((s) => !pos.has(s.id)), ...all.filter((s) => pos.has(s.id)).sort((a, b) => pos.get(a.id)! - pos.get(b.id)!)];
}

/** One of the chosen mushaf's sessions. */
export function getSession(id: string): SessionRecord | null {
  return readAll().find((s) => s.id === id && s.riwayah === RIWAYAH) ?? null;
}

export function putSession(s: SessionRecord): void {
  writeAll([...readAll().filter((x) => x.id !== s.id), s]);
}

export function renameSession(id: string, name: string): void {
  writeAll(readAll().map((s) => (s.id === id ? { ...s, name: name.trim() } : s)));
}

/** Erases a session's mistakes and warnings (the reciter starts its review afresh). Its place in the list doesn't change. */
export function clearMistakes(id: string): void {
  writeAll(readAll().map((s) => (s.id === id ? { ...s, mistakes: [], warnings: [] } : s)));
}

export function deleteSession(id: string): void {
  writeAll(readAll().filter((s) => s.id !== id));
  const order = readOrder();
  if (order.includes(id)) setSessionOrder(order.filter((x) => x !== id));
}

/** "surah:ayah" keys → runs of consecutive ayahs per surah, in mushaf order. */
export function ayahRuns(keys: string[]): { surah: number; from: number; to: number }[] {
  const refs = [...new Set(keys)]
    .map((k) => k.split(":").map(Number) as [number, number])
    .filter(([s, a]) => s > 0 && a > 0)
    .sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const runs: { surah: number; from: number; to: number }[] = [];
  for (const [surah, ayah] of refs) {
    const r = runs.at(-1);
    if (r && r.surah === surah && r.to + 1 === ayah) r.to = ayah;
    else runs.push({ surah, from: ayah, to: ayah });
  }
  return runs;
}

// ------------------------------------------------------------------------------------------------ Backup
// The sessions live in the home-screen app's own storage, which iOS erases with its icon (the user, 2026-12-16: a
// reinstall lost them). A file the reciter keeps (Files, iCloud Drive, a message to themselves) brings them back: it
// never goes anywhere by itself.
const RIWAYAHS: Riwayah[] = ["hafs", "warsh", "qalun"];
const BACKUP = "tilawati-sessions";

/** Every session, of every mushaf, with each list's order: the backup file's text. */
export function exportSessions(now: number): string {
  const order = Object.fromEntries(RIWAYAHS.map((r) => [r, readOrder(r)]));
  return JSON.stringify({ app: "tilawati", kind: BACKUP, v: 1, at: now, sessions: readAll(), order });
}

/** The backup's file name, by its date. */
export const backupName = (now: number): string => `${BACKUP}-${new Date(now).toISOString().slice(0, 10)}.json`;

/**
 * Reads a backup back in, adding to what is there: a session on both sides keeps its newer copy, a broken one is
 * skipped. Each list's order comes back after the sessions already in it. Null: not a Tilawati backup. `saved`
 * false: the phone couldn't keep them (full, or private mode), and nothing changed.
 */
export function importSessions(text: string): { added: number; updated: number; saved: boolean } | null {
  let file: unknown;
  try { file = JSON.parse(text); } catch { return null; }
  const f = file as Record<string, unknown> | null;
  if (!f || typeof f !== "object" || f.app !== "tilawati" || f.kind !== BACKUP || !Array.isArray(f.sessions)) return null;
  const all = readAll(), at = new Map(all.map((s, i) => [s.id, i]));
  let added = 0, updated = 0;
  for (const r of f.sessions.filter(valid)) {
    const s: SessionRecord = { ...r, riwayah: isRiwayah(r.riwayah) ? r.riwayah : "hafs", warnings: Array.isArray(r.warnings) ? r.warnings.filter((m) => isPlace(m) && typeof m.errorClass === "string") : [] };
    const i = at.get(s.id);
    if (i === undefined) { at.set(s.id, all.length); all.push(s); added++; }
    else if (s.updatedAt > all[i].updatedAt) { all[i] = s; updated++; }
  }
  if (!writeAll(all)) return { added, updated, saved: false };
  const order = (f.order && typeof f.order === "object" ? f.order : {}) as Record<string, unknown>;
  for (const r of RIWAYAHS) {
    const theirs = Array.isArray(order[r]) ? (order[r] as unknown[]).filter((x): x is string => typeof x === "string") : [];
    const mine = readOrder(r);
    if (theirs.some((id) => !mine.includes(id))) setSessionOrder([...mine, ...theirs.filter((id) => !mine.includes(id))], r);
  }
  return { added, updated, saved: true };
}
