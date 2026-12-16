// The player under the mushaf (the user's request, 2026-12-07): one button pauses the recitation and continues it on
// the same screen; the session's notes wait behind their own button instead of opening when the recitation stops.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearNotes, panelFor, readingMode, refreshNotes, setPaused, toggleNotes } from "../src/player";

const html = readFileSync("index.html", "utf8");
const $ = (id: string) => document.getElementById(id)!;
const note = (text: string) => {
  const li = document.createElement("li");
  li.textContent = text;
  $("notes").append(li);
};

beforeEach(() => {
  document.documentElement.innerHTML = html.slice(html.indexOf("<head"), html.lastIndexOf("</html>")).replace(/<script[\s\S]*?<\/script>/g, "");
  clearNotes(document);
});

describe("the player", () => {
  it("pauses while listening and continues once paused: the same button, its icon and name following", () => {
    setPaused(document, false);
    expect($("btn-stop").dataset.state).toBe("listening");
    expect($("btn-stop").getAttribute("aria-label")).toBe("إيقاف مؤقت");
    setPaused(document, true);
    expect($("btn-stop").dataset.state).toBe("paused");
    expect($("btn-stop").getAttribute("aria-label")).toBe("تابِع");
    expect($("btn-stop").title).toBe("تابِع");
  });

  it("has no screen of its own after a pause: the player stays, there is no stopped view", () => {
    expect(document.getElementById("view-stopped")).toBeNull();
    const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
    expect(main).not.toContain('show("stopped")');
    expect(main).toContain('show("paused")');
  });
});

describe("the session's notes", () => {
  it("are behind their button, with how many there are; never open by themselves", () => {
    refreshNotes(document);
    expect($("btn-notes").querySelector(".notes-count")!.textContent).toBe("");
    expect(($("btn-notes") as HTMLButtonElement).disabled).toBe(true);
    note("a");
    note("b");
    refreshNotes(document);
    expect($("notes-wrap").hidden).toBe(true);
    expect($("btn-notes").querySelector(".notes-count")!.textContent).toBe("٢");
    expect(($("btn-notes") as HTMLButtonElement).disabled).toBe(false);
    // The checking button, where the list now lives, shows the count too (2026-12-13).
    expect($("btn-check").querySelector(".notes-count")!.textContent).toBe("٢");
  });

  it("open and close from their button", () => {
    note("a");
    toggleNotes(document);
    expect($("notes-wrap").hidden).toBe(false);
    expect($("btn-notes").getAttribute("aria-expanded")).toBe("true");
    toggleNotes(document);
    expect($("notes-wrap").hidden).toBe(true);
    expect($("btn-notes").getAttribute("aria-expanded")).toBe("false");
  });

  it("close when the list is emptied (erased, another session)", () => {
    note("a");
    toggleNotes(document);
    clearNotes(document);
    expect($("notes").childElementCount).toBe(0);
    expect($("notes-wrap").hidden).toBe(true);
    note("b");
    refreshNotes(document);
    expect($("notes-wrap").hidden).toBe(true); // a new list doesn't open by itself
  });

  it("show under the mushaf while listening too, when opened", () => {
    const css = readFileSync("src/tilawa-demo/site.css", "utf8");
    expect(css).not.toContain('body[data-view="listening"] #notes-wrap { display: none; }');
  });
});

describe("paused (the user's feedback, 2026-12-07)", () => {
  const css = readFileSync("src/tilawa-demo/site.css", "utf8");
  it("stays in reading mode like listening: no bottom bar, the page as tall", () => {
    expect(css).toContain('body:is([data-view="listening"], [data-view="paused"], [data-view="loading"], [data-view="mic-pending"]):not(.sessions-open) .tabbar { display: none; }');
    expect(css).toContain('body:is([data-view="listening"], [data-view="paused"]) .hero { height: 100svh; }');
  });

  it("has a close button, back to the screen with the bar", () => {
    expect($("btn-close").getAttribute("aria-label")).toBe("إغلاق");
    expect(readFileSync("src/tilawa-demo/main.ts", "utf8")).toMatch(/\$\("btn-close"\)\.addEventListener\("click", async \(\) => \{[^}]*goHome\(\)/);
  });

  it("never puts a long message on the place line: a take that found nothing says it is paused", () => {
    const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
    expect(main).not.toContain('$("place").textContent = summary(');
    expect(main).toContain('t("Paused", "متوقّف مؤقتًا", "En pause")');
  });
});

describe("the code review's points (2026-12-08)", () => {
  const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
  const css = readFileSync("src/tilawa-demo/site.css", "utf8");


  it("keeps each take's notes apart: the engine numbers its notes from 1 again in every take", () => {
    expect(main).toMatch(/private readonly tag = `t\$\{\+\+RecitationView\.takes\}:`;/);
    expect(main).not.toContain("CSS.escape(e.id)");
    expect(main).toContain("CSS.escape(this.tag + e.id)");
  });

  it("draws the index over the bar, and closes it when a take starts or a page opens", () => {
    expect(css).toMatch(/\.index-page \{\n  position: fixed; inset: 0; z-index: 75;/);
    expect(main).toMatch(/function startFresh\([^)]*\) \{\n  closeIndex\(\);/);
    expect(main).toMatch(/function closePages\(\) \{\n  closeIndex\(\);/);
    expect(main).toMatch(/function goHome\(\) \{\n  closeIndex\(\);/);
  });

  it("keeps the place chosen in the index for a retry and for continuing after a pause", () => {
    expect(main).toContain("lastStart = { passage, sessionId, at, afterPause };");
    expect(main).toContain('$("btn-retry-load").addEventListener("click", () => void start(lastStart.passage, undefined, lastStart.sessionId, lastStart.at, lastStart.afterPause));');
    // ▶ after a pause: from where it paused, nothing moving (browse.ts; its tests), unless swiped to another page since.
    expect(main).toMatch(/view: "paused", active: activeSessionId && getSession\(activeSessionId\) \? activeSessionId : null, latest: [^,]+, pausedAt: lastStart\.at \?\? null/);
  });
});

describe("reading mode's player (the user's request, 2026-12-08)", () => {
  const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
  const css = readFileSync("src/tilawa-demo/site.css", "utf8");
  it("has ✕ in place of «+», listening or paused: a new session is chosen only from the screen with the bar", () => {
    expect(document.getElementById("btn-new-take")).toBeNull();
    expect($("btn-close").closest(".listen-actions")).not.toBeNull();
    expect(css).not.toContain('body:not([data-view="paused"]) #btn-close { display: none; }');
    expect(main).toMatch(/\$\("btn-close"\)\.addEventListener\("click", async \(\) => \{\n  if \(switching\) return;\n  if \(take\) await stop\(\);\n  if \(!take\) goHome\(\);/);
  });
});

describe("the mushafs, a page of their own (the user's request, 2026-12-08)", () => {
  const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
  it("is in the More menu, and no longer in Settings", () => {
    expect($("menu-mushafs").getAttribute("role")).toBe("menuitem");
    expect($("mushafs-page").querySelectorAll('input[name="riwayah"]').length).toBe(3);
    expect($("settings-page").querySelector('input[name="riwayah"]')).toBeNull();
    expect(main).toContain('$("menu-mushafs").addEventListener("click", () => { closeMenu(); openPage("mushafs"); });');
    expect(main).toContain('type Page = "sessions" | "settings" | "about" | "mushafs";');
  });
});

describe("pause and ▶ stay still (the user's request, 2026-12-11)", () => {
  it("reading mode holds through loading and the microphone's wait only when ▶ continues after a pause", () => {
    expect(readingMode("paused", false)).toBe(true);
    // ▶ after a pause: loading, then the microphone, then listening, all in reading mode (no zoom out and in).
    expect(readingMode("loading", true)).toBe(true);
    expect(readingMode("mic-pending", true)).toBe(true);
    expect(readingMode("listening", true)).toBe(true);
    // Any other start (replay, the index, ▶ from home): as before, reading mode once listening.
    expect(readingMode("loading", false)).toBe(false);
    expect(readingMode("mic-pending", false)).toBe(false);
    // A failure shows its panel over the whole mushaf, whatever the start.
    expect(readingMode("mic-error", true)).toBe(false);
    expect(readingMode("load-error", true)).toBe(false);
    expect(readingMode("idle", true)).toBe(false);
  });
});

describe("▶ after a pause: the player stays (the code review, 2026-12-11)", () => {
  it("keeps the listening player through loading and the microphone's wait, only when continuing", () => {
    expect(panelFor("loading", true)).toBe("listening");
    expect(panelFor("mic-pending", true)).toBe("listening");
    expect(panelFor("loading", false)).toBe("loading");
    expect(panelFor("mic-pending", false)).toBe("mic-pending");
    expect(panelFor("paused", false)).toBe("listening");
    expect(panelFor("mic-error", true)).toBe("mic-error");
  });
});

describe("after ▶, the page the reader was left on stays (the review, 2026-12-11)", () => {
  const mushaf = readFileSync("src/tilawa-demo/mushaf.ts", "utf8");
  it("an ayah kept ahead by lock(still) keeps the next page framed when its earlier words are followed", () => {
    expect(mushaf).toMatch(/keptAhead = i;/);
    expect(mushaf).toMatch(/if \(!last && i0 !== keptAhead\)/);
  });
});

describe("the orange switch off on Warsh (the review, 2026-12-11)", () => {
  it("hides the madd warnings but, with diagnostics on, still times the madds for the report", () => {
    expect(readFileSync("src/tilawa-demo/main.ts", "utf8")).toMatch(/const maddWanted = \(\) => WARSH && tuned\("madd\.on"\) === 1 && \(settings\.maddWarn \|\| settings\.diagnostics\)/);
  });
});

describe("the list, opened from the checking menu (the review, 2026-12-13)", () => {
  it("closes with one tap, from its own heading's close button", () => {
    note("a");
    toggleNotes(document);
    expect($("btn-notes-close").closest("#notes-wrap")).not.toBeNull();
    expect(readFileSync("src/tilawa-demo/main.ts", "utf8")).toMatch(/\$\("btn-notes-close"\)\.addEventListener\("click", \(\) => toggleNotes\(document\)\)/);
  });

  it("keeps its count bright on the checking button when checking is off", () => {
    expect(readFileSync("src/tilawa-demo/site.css", "utf8")).toContain('#btn-check[data-mode="off"] svg { opacity: 0.6; }');
  });
});

describe("every red word is in the list at once (the user's report, 2026-12-13)", () => {
  const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
  it("lists a mistake when it turns red (suspected), not only once confirmed", () => {
    expect(main).not.toContain('if (e.state === "confirmed" && !document.querySelector(`[data-note="${CSS.escape(this.tag + e.id)}"]`)) this.addNote(e);');
    expect(main).toMatch(/if \(!old \|\| moved \|\| e\.state === "confirmed"\) this\.putNote\(e, old\);/);
  });
});

describe("the list follows the red (the review, 2026-12-13)", () => {
  const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
  it("rewrites a suspected mistake's line when it moves to another word or changes kind", () => {
    expect(main).toMatch(/const moved = !!prev && \(prev\.location\.word !== e\.location\.word \|\| prev\.errorClass !== e\.errorClass\);/);
    expect(main).toMatch(/if \(!old \|\| moved \|\| e\.state === "confirmed"\) this\.putNote\(e, old\);/);
  });

  it("lists the red word of leaving one's place", () => {
    expect(main).toMatch(/this\.listNote\(this\.tag \+ stray\.id, "left_place"/);
  });
});

describe("the first launch opens on al-Fatiha (the user's request, 2026-12-13)", () => {
  const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
  it("rests on al-Fatiha's page instead of playing the example on another page", () => {
    expect(main).toMatch(/if \(mushaf\) \{\s*\$\("example"\)\.hidden = true;\s*mushaf\.past\(\[\]\);[\s\S]{0,200}mushaf\.open\(mushaf\.index\(1, 1\)\)/);
    expect(readFileSync("src/tilawa-demo/mushaf.ts", "utf8")).toMatch(/open\(i\) \{/);
  });
});

describe("after the review (2026-12-13)", () => {
  const main = readFileSync("src/tilawa-demo/main.ts", "utf8");
  it("opens al-Fatiha only on the first launch's first showing, not on every return home", () => {
    expect(main).toMatch(/if \(!openedFirst\) \{ openedFirst = true; mushaf\.open\(mushaf\.index\(1, 1\)\); \}/);
  });
  it("doesn't mark القراءة while a recitation is paused", () => {
    expect(main).toContain('["idle", "ready"].includes(document.body.dataset.view ?? "")');
  });
});

describe("reading mode fits any phone's width (the user's report, 2026-12-13: a Galaxy Ultra, the page cut off)", () => {
  it("keeps the whole page within the screen's width as well as its height", () => {
    expect(readFileSync("src/tilawa-demo/mushaf.ts", "utf8")).toContain("zoom = Math.min(closeZoom(), (H - 6) / ph, (W - 8) / pw);");
  });
});

describe("the player's buttons fit a narrow phone (the user's report, 2026-12-13)", () => {
  it("sizes the round buttons from the screen's width, not a fixed 42px", () => {
    const css = readFileSync("src/tilawa-demo/site.css", "utf8");
    expect(css).toMatch(/\.listen-actions \{\s*--rb: clamp\(24px, calc\(\(100vw - 2 \* var\(--pad\) - 64px\) \/ 7\.19\)/);
    expect(css).toMatch(/width: var\(--rb, 42px\); height: var\(--rb, 42px\)/);
  });
});

describe("pages wait for the Quran font (the user's report, 2026-12-13: al-Fatiha and al-Baqarah's first page in another font)", () => {
  // A canvas whose Quran font turns drawable when `live` says so: until then it measures as the monospace fallback.
  async function withCanvas() {
    const state = { live: false, measured: 0 };
    vi.resetModules();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function () {
      const c = { font: "", measureText: (t: string) => { state.measured++; return { width: t.length * (state.live && /Amiri|KFGQPC/.test(c.font) ? 30 : 60) }; } };
      return c as unknown as CanvasRenderingContext2D;
    });
    const page = await import("../src/tilawa-demo/mushaf/page");
    return { state, page };
  }
  afterEach(() => vi.restoreAllMocks());

  it("isn't live while the canvas still draws the fallback, and is once it draws the font", async () => {
    const { state, page } = await withCanvas();
    expect(page.fontLive()).toBe(false);
    state.live = true;
    expect(page.fontLive()).toBe(true);
  });
  it("once live, stays live without measuring again", async () => {
    const { state, page } = await withCanvas();
    state.live = true;
    page.fontLive();
    const n = state.measured;
    expect(page.fontLive()).toBe(true);
    expect(state.measured).toBe(n);
  });
  it("forgets word widths taken with the fallback when the font turns live", async () => {
    const { state, page } = await withCanvas();
    page.measureWords(["ٱلۡحَمۡدُ"]);
    state.live = true;
    page.fontLive();
    const n = state.measured;
    page.measureWords(["ٱلۡحَمۡدُ"]);
    expect(state.measured).toBe(n + 1); // measured again, with the font
  });
  it("waits for the font, and gives up after the time given", async () => {
    vi.useFakeTimers();
    try {
      const { state, page } = await withCanvas();
      const ready = page.fontReady(1000);
      await vi.advanceTimersByTimeAsync(200);
      state.live = true;
      await vi.advanceTimersByTimeAsync(100);
      await expect(ready).resolves.toBe(true);
      const again = await withCanvas();
      const late = again.page.fontReady(300);
      await vi.advanceTimersByTimeAsync(400);
      await expect(late).resolves.toBe(false);
    } finally { vi.useRealTimers(); }
  });
});
