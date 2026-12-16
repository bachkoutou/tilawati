import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { applySitting, backupName, exportSessions, getSession, importSessions, listedSessions, loadSessions, newSession, putSession, setSessionOrder, type SessionRecord } from "../src/sessions";

beforeEach(() => localStorage.clear());

const session = (now: number, over: Partial<SessionRecord> = {}): SessionRecord => ({
  ...applySitting(newSession(now), { ayahs: [{ surah: 2, ayah: now % 200 + 1 }], mistakes: [], last: { surah: 2, ayah: 1, word: 1 }, seconds: 60 }, now),
  ...over,
});

describe("the sessions' backup (the user, 2026-12-16: a reinstall erased them)", () => {
  it("writes every session, of every mushaf, with the list's order, into one file and reads it back after a reinstall", () => {
    const a = session(1000), b = session(2000, { name: "البقرة" }), w = session(3000, { riwayah: "warsh" });
    [a, b, w].forEach(putSession);
    setSessionOrder([a.id, b.id]);
    const file = exportSessions(5000);

    localStorage.clear(); // the icon deleted and added again
    expect(loadSessions()).toEqual([]);
    expect(importSessions(file)).toEqual({ added: 3, updated: 0 });
    expect(getSession(a.id)).toEqual(a);
    expect(getSession(b.id)?.name).toBe("البقرة");
    expect(JSON.parse(localStorage.getItem("tilawati-sessions")!).some((s: SessionRecord) => s.id === w.id && s.riwayah === "warsh")).toBe(true);
    expect(listedSessions().map((s) => s.id)).toEqual([a.id, b.id]); // the reciter's order is back
  });

  it("adds to what is there: the same session on both sides keeps its newer copy, and nothing is doubled", () => {
    const a = session(1000), b = session(2000);
    [a, b].forEach(putSession);
    const file = exportSessions(5000);
    putSession({ ...a, updatedAt: 9000, seconds: 999 }); // a recited again since the backup
    const c = session(4000);
    putSession(c);
    expect(importSessions(file)).toEqual({ added: 0, updated: 0 });
    expect(getSession(a.id)?.seconds).toBe(999);
    expect(loadSessions()).toHaveLength(3);

    localStorage.clear();
    putSession({ ...b, updatedAt: 1500, seconds: 1 }); // an older copy than the file's
    expect(importSessions(file)).toEqual({ added: 1, updated: 1 });
    expect(getSession(b.id)?.seconds).toBe(b.seconds);
  });

  it("refuses a file that isn't a Tilawati backup, and skips a broken session rather than the whole file", () => {
    expect(importSessions("not json")).toBeNull();
    expect(importSessions(JSON.stringify({ hello: 1 }))).toBeNull();
    expect(importSessions(JSON.stringify([session(1)]))).toBeNull();
    const file = JSON.parse(exportSessions(1));
    file.sessions = [session(1000), { id: 7 }];
    expect(importSessions(JSON.stringify(file))).toEqual({ added: 1, updated: 0 });
  });

  it("names the file by its date, to find it in Files", () => {
    expect(backupName(Date.UTC(2026, 11, 16, 12))).toBe("tilawati-sessions-2026-12-16.json");
  });

  it("has its two buttons in Settings, in the three languages", () => {
    const html = readFileSync("index.html", "utf8");
    expect(html).toMatch(/<button id="btn-backup"[^>]*data-i18n="backup-save"/);
    expect(html).toMatch(/<button id="btn-restore"[^>]*data-i18n="backup-restore"/);
    expect(html).toMatch(/<input id="restore-file" type="file"/);
  });
});
