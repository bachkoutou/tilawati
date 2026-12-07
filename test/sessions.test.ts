import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applySitting,
  ayahRuns,
  clearMistakes,
  deleteSession,
  getSession,
  loadSessions,
  newSession,
  putSession,
  renameSession,
  type Sitting,
} from "../src/sessions";

beforeEach(() => localStorage.clear());

const sitting = (over: Partial<Sitting> = {}): Sitting => ({
  ayahs: [{ surah: 3, ayah: 121 }, { surah: 3, ayah: 122 }],
  mistakes: [{ errorClass: "omitted_word", location: { surah: 3, ayah: 122, word: 4 }, expected: "ٱللَّهُ" }],
  last: { surah: 3, ayah: 122, word: 7 },
  seconds: 90,
  ...over,
});

describe("applySitting", () => {
  it("keeps what was expected and what was heard, for mistakes and warnings (the model's sounds)", () => {
    const s = applySitting(newSession(1000), sitting({
      mistakes: [{ errorClass: "hafs_reading", location: { surah: 1, ayah: 4, word: 1 }, expected: "مaلiكi", heard: "مAلiكi", rule: "farsh" }],
      warnings: [{ errorClass: "haraka", location: { surah: 1, ayah: 5, word: 2 }, expected: "نaعبuدu", heard: "نaعبaدu" }],
    }), 5000);
    expect(s.mistakes[0]).toMatchObject({ expected: "مaلiكi", heard: "مAلiكi", rule: "farsh" });
    expect(s.warnings[0]).toMatchObject({ expected: "نaعبuدu", heard: "نaعبaدu" });
  });

  it("adds the sitting's ayahs, mistakes, place and time to the session", () => {
    const base = newSession(1000);
    const s = applySitting(base, sitting(), 5000);
    expect(s.id).toBe(base.id);
    expect(s.createdAt).toBe(1000);
    expect(s.updatedAt).toBe(5000);
    expect(s.ayahs).toEqual(["3:121", "3:122"]);
    expect(s.mistakes).toEqual([{ surah: 3, ayah: 122, word: 4, errorClass: "omitted_word", expected: "ٱللَّهُ", at: 5000 }]);
    expect(s.last).toEqual({ surah: 3, ayah: 122, word: 7 });
    expect(s.seconds).toBe(90);
  });

  it("is idempotent: the same sitting on the same base gives the same session", () => {
    const base = newSession(1000);
    const once = applySitting(base, sitting(), 5000);
    expect(applySitting(base, sitting(), 5000)).toEqual(once);
  });

  it("adds to what earlier sittings recorded, without repeating ayahs", () => {
    const first = applySitting(newSession(1000), sitting(), 5000);
    const second = applySitting(first, sitting({ ayahs: [{ surah: 3, ayah: 122 }, { surah: 3, ayah: 123 }], mistakes: [], last: { surah: 3, ayah: 123, word: 2 }, seconds: 30 }), 9000);
    expect(second.ayahs).toEqual(["3:121", "3:122", "3:123"]);
    expect(second.mistakes).toHaveLength(1);
    expect(second.seconds).toBe(120);
    expect(second.last).toEqual({ surah: 3, ayah: 123, word: 2 });
  });

  it("keeps the harakat warnings apart, once per word and kind across sittings", () => {
    const w = { errorClass: "haraka", location: { surah: 1, ayah: 5, word: 2 }, at: 3000 };
    const first = applySitting(newSession(1000), sitting({ warnings: [w] }), 5000);
    expect(first.warnings).toEqual([{ surah: 1, ayah: 5, word: 2, errorClass: "haraka", at: 3000 }]);
    expect(first.mistakes).toHaveLength(1);
    const second = applySitting(first, sitting({ mistakes: [], warnings: [{ ...w, at: 8000 }, { ...w, errorClass: "madd" }] }), 9000);
    expect(second.warnings.map((x) => `${x.errorClass}@${x.at}`)).toEqual(["haraka@3000", "madd@3000"]);
  });

  it("keeps a session whose warnings are broken, without them", () => {
    const s = applySitting(newSession(1000), sitting(), 2000);
    localStorage.setItem("tilawati-sessions", JSON.stringify([{ ...s, warnings: null }, { ...s, id: "b", warnings: [{ surah: 1 }, { surah: 1, ayah: 2, word: 3, errorClass: "madd", at: 1 }] }]));
    const all = loadSessions();
    expect(all).toHaveLength(2);
    expect(all.find((x) => x.id === s.id)?.warnings).toEqual([]);
    expect(all.find((x) => x.id === "b")?.warnings).toHaveLength(1);
  });

  it("reads sessions saved before warnings existed", () => {
    const old = applySitting(newSession(1000), sitting(), 2000) as Partial<ReturnType<typeof applySitting>>;
    delete old.warnings;
    localStorage.setItem("tilawati-sessions", JSON.stringify([old]));
    expect(loadSessions()[0].warnings).toEqual([]);
  });

  it("keeps the time each mistake was first seen, when the sitting gives one", () => {
    const m = { errorClass: "omitted_word", location: { surah: 3, ayah: 122, word: 4 }, at: 3000 };
    expect(applySitting(newSession(1000), sitting({ mistakes: [m] }), 9000).mistakes[0].at).toBe(3000);
  });

  it("keeps the earlier place when the sitting never found one", () => {
    const first = applySitting(newSession(1000), sitting(), 5000);
    expect(applySitting(first, sitting({ ayahs: [], mistakes: [], last: null, seconds: 5 }), 6000).last).toEqual({ surah: 3, ayah: 122, word: 7 });
  });
});

describe("storage", () => {
  it("saves, lists most recent first, renames and deletes", () => {
    const a = applySitting(newSession(1000), sitting(), 2000);
    const b = applySitting(newSession(3000), sitting(), 4000);
    putSession(a);
    putSession(b);
    expect(loadSessions().map((s) => s.id)).toEqual([b.id, a.id]);
    renameSession(a.id, "  جزء عمّ  ");
    expect(getSession(a.id)?.name).toBe("جزء عمّ");
    putSession({ ...a, name: "جزء عمّ", updatedAt: 9000 });
    expect(loadSessions()[0].id).toBe(a.id);
    deleteSession(a.id);
    expect(loadSessions().map((s) => s.id)).toEqual([b.id]);
    expect(getSession(a.id)).toBeNull();
  });

  it("replaces a session saved again under the same id", () => {
    const a = applySitting(newSession(1000), sitting(), 2000);
    putSession(a);
    putSession({ ...a, seconds: 500 });
    expect(loadSessions()).toHaveLength(1);
    expect(loadSessions()[0].seconds).toBe(500);
  });

  it("survives broken storage and drops malformed entries", () => {
    localStorage.setItem("tilawati-sessions", "{nope");
    expect(loadSessions()).toEqual([]);
    const good = applySitting(newSession(1000), sitting(), 2000);
    localStorage.setItem("tilawati-sessions", JSON.stringify([good, { id: 3 }, null, "x"]));
    expect(loadSessions().map((s) => s.id)).toEqual([good.id]);
  });

  it("erases a session's mistakes and keeps the rest of it", () => {
    const a = applySitting(newSession(1000), sitting(), 2000);
    const b = applySitting(newSession(3000), sitting(), 4000);
    putSession(a);
    putSession(b);
    clearMistakes(a.id);
    expect(getSession(a.id)).toEqual({ ...a, mistakes: [], warnings: [] });
    expect(getSession(b.id)?.mistakes).toHaveLength(1);
    clearMistakes("nope");
    expect(loadSessions()).toHaveLength(2);
  });

  it("makes room by dropping diagnostics reports when storage is full", () => {
    localStorage.setItem("tilawati-diagnostics", "[\"big\"]");
    const real = Storage.prototype.setItem;
    let fails = 1;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (fails-- > 0) throw new DOMException("full", "QuotaExceededError");
      real.call(this, k, v);
    });
    const a = applySitting(newSession(1000), sitting(), 2000);
    putSession(a);
    spy.mockRestore();
    expect(getSession(a.id)).not.toBeNull();
    expect(localStorage.getItem("tilawati-diagnostics")).toBeNull();
  });

  it("gives each new session its own id", () => {
    expect(newSession(1).id).not.toBe(newSession(1).id);
  });
});

describe("ayahRuns", () => {
  it("groups consecutive ayahs of a surah, in mushaf order", () => {
    expect(ayahRuns(["3:123", "3:121", "3:122", "3:150", "2:5", "2:6"])).toEqual([
      { surah: 2, from: 5, to: 6 },
      { surah: 3, from: 121, to: 123 },
      { surah: 3, from: 150, to: 150 },
    ]);
  });

  it("is empty for nothing", () => {
    expect(ayahRuns([])).toEqual([]);
  });
});

describe("sessions and the two mushafs", () => {
  type Mod = typeof import("../src/sessions");
  const on = async (r: "hafs" | "warsh"): Promise<Mod> => {
    localStorage.setItem("tilawati-riwayah", r);
    vi.resetModules();
    return import("../src/sessions");
  };

  it("a new session records the chosen mushaf", async () => {
    expect((await on("warsh")).newSession(1).riwayah).toBe("warsh");
    expect((await on("hafs")).newSession(1).riwayah).toBe("hafs");
  });

  it("lists and opens only the chosen mushaf's sessions; those saved before count as Hafs", async () => {
    putSession({ ...newSession(1), id: "old" } as ReturnType<typeof newSession>); // as saved before: no riwayah
    const raw = JSON.parse(localStorage.getItem("tilawati-sessions")!);
    delete raw[0].riwayah;
    localStorage.setItem("tilawati-sessions", JSON.stringify(raw));
    const w = await on("warsh");
    w.putSession({ ...w.newSession(2), id: "w" });
    expect(w.loadSessions().map((s) => s.id)).toEqual(["w"]);
    expect(w.getSession("old")).toBeNull();
    const h = await on("hafs");
    expect(h.loadSessions().map((s) => s.id)).toEqual(["old"]);
    expect(h.getSession("w")).toBeNull();
  });

  it("saving, renaming or deleting on one mushaf never touches the other's sessions", async () => {
    const h = await on("hafs");
    h.putSession({ ...h.newSession(1), id: "h" });
    const w = await on("warsh");
    w.putSession({ ...w.newSession(2), id: "w" });
    w.renameSession("w", "ورش");
    w.deleteSession("w");
    expect(w.loadSessions()).toEqual([]);
    expect((await on("hafs")).loadSessions().map((s) => s.id)).toEqual(["h"]);
  });
});
