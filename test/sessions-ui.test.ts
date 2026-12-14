import { beforeEach, describe, expect, it, vi } from "vitest";
import { applySitting, clearMistakes, getSession, loadSessions, newSession, putSession } from "../src/sessions";
import { formatDuration, renderSessions, type SessionsDeps } from "../src/sessions-ui";

let root: HTMLElement;
let deps: SessionsDeps & { onResume: ReturnType<typeof vi.fn>; onReview: ReturnType<typeof vi.fn>; onErase: ReturnType<typeof vi.fn> };

function seed(name = "", at = 2000) {
  const s = applySitting(newSession(at - 1000), {
    ayahs: [{ surah: 3, ayah: 121 }, { surah: 3, ayah: 122 }],
    mistakes: [{ errorClass: "omitted_word", location: { surah: 3, ayah: 122, word: 4 } }],
    last: { surah: 3, ayah: 122, word: 7 },
    seconds: 600,
  }, at);
  putSession({ ...s, name });
  return s;
}

const items = () => [...root.querySelectorAll<HTMLElement>("[data-session]")];
const button = (item: HTMLElement, action: string) => item.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!;

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = "";
  root = document.createElement("ol");
  document.body.append(root);
  deps = {
    runLabel: (r) => `S${r.surah} ${r.from}-${r.to}`,
    wordText: (m) => `w${m.word}`,
    mistakeLabel: (c) => c,
    ruleLabel: (r) => `rule:${r}`,
    onResume: vi.fn(),
    onReview: vi.fn(),
    onErase: vi.fn((id: string) => clearMistakes(id)),
  };
});

describe("renderSessions", () => {
  it("lists sessions, most recent first, with ranges, time and mistakes", () => {
    seed("الأولى", 2000);
    seed("", 5000);
    renderSessions(root, deps);
    expect(items()).toHaveLength(2);
    const [recent, older] = items();
    expect(older.textContent).toContain("الأولى");
    expect(recent.textContent).toContain("S3 121-122");
    expect(recent.textContent).toContain(formatDuration(600));
    expect(recent.querySelector("[data-mistakes]")?.textContent).toContain("w4");
    expect(recent.querySelector("[data-mistakes]")?.textContent).toContain("omitted_word");
  });

  it("says what was heard for a mistake and a warning, as vowelled letters", () => {
    const s = applySitting(newSession(1000), {
      ayahs: [{ surah: 1, ayah: 4 }],
      mistakes: [{ errorClass: "hafs_reading", location: { surah: 1, ayah: 4, word: 1 }, expected: "مaلiكi", heard: "مAلiكi", rule: "farsh" }],
      warnings: [{ errorClass: "haraka", location: { surah: 1, ayah: 5, word: 2 }, expected: "نaعبuدu", heard: "نaعبaدu" }],
      last: null,
      seconds: 60,
    }, 2000);
    putSession(s);
    renderSessions(root, deps);
    expect(root.querySelector("[data-mistakes]")?.textContent).toContain("مَالِكِ");
    expect(root.querySelector("[data-mistakes]")?.textContent).toContain("rule:farsh");
    expect(root.querySelector("[data-warnings]")?.textContent).toContain("نَعْبَدُ");
  });

  it("says so when there are none", () => {
    renderSessions(root, deps);
    expect(items()).toHaveLength(0);
    expect(root.textContent).not.toBe("");
  });

  it("resumes a session on tap", () => {
    const s = seed();
    renderSessions(root, deps);
    button(items()[0], "resume").click();
    expect(deps.onResume).toHaveBeenCalledWith(s.id);
  });

  it("opens a mistake in the mushaf on tap", () => {
    const s = seed();
    renderSessions(root, deps);
    items()[0].querySelector<HTMLButtonElement>('[data-action="review"]')!.click();
    expect(deps.onReview).toHaveBeenCalledWith(s.id, expect.objectContaining({ surah: 3, ayah: 122, word: 4 }));
  });

  it("lists mistakes in mushaf order", () => {
    const s = applySitting(newSession(1000), {
      ayahs: [],
      mistakes: [
        { errorClass: "a", location: { surah: 3, ayah: 125, word: 1 } },
        { errorClass: "b", location: { surah: 2, ayah: 7, word: 2 } },
        { errorClass: "c", location: { surah: 3, ayah: 122, word: 9 } },
      ],
      last: null,
      seconds: 60,
    }, 2000);
    putSession(s);
    renderSessions(root, deps);
    const words = [...items()[0].querySelectorAll('[data-action="review"]')].map((b) => b.textContent);
    expect(words).toEqual([expect.stringContaining("w2"), expect.stringContaining("w9"), expect.stringContaining("w1")]);
  });

  it("lists harakat warnings apart, each opening its page", () => {
    const s = applySitting(newSession(1000), {
      ayahs: [{ surah: 1, ayah: 5 }], mistakes: [], last: null, seconds: 60,
      warnings: [{ errorClass: "madd", location: { surah: 1, ayah: 3, word: 2 } }, { errorClass: "haraka", location: { surah: 1, ayah: 2, word: 1 } }],
    }, 2000);
    putSession(s);
    renderSessions(root, deps);
    const list = items()[0].querySelector<HTMLElement>("[data-warnings]")!;
    expect(list.hidden).toBe(false);
    const buttons = [...list.querySelectorAll<HTMLButtonElement>('[data-action="review"]')];
    expect(buttons.map((b) => b.textContent)).toEqual([expect.stringContaining("w1"), expect.stringContaining("w2")]);
    expect(items()[0].querySelector("[data-mistakes]")!.hasAttribute("hidden")).toBe(true);
    buttons[1].click();
    expect(deps.onReview).toHaveBeenCalledWith(s.id, expect.objectContaining({ surah: 1, ayah: 3, word: 2, errorClass: "madd" }));
    expect(button(items()[0], "erase")).not.toBeNull(); // warnings alone can be erased
  });

  it("erases a session's mistakes only on a second tap", () => {
    const s = seed();
    renderSessions(root, deps);
    button(items()[0], "erase").click();
    expect(deps.onErase).not.toHaveBeenCalled();
    expect(button(items()[0], "erase").dataset.armed).toBe("true");
    button(items()[0], "erase").click();
    expect(deps.onErase).toHaveBeenCalledWith(s.id);
    expect(getSession(s.id)?.mistakes).toEqual([]);
    expect(button(items()[0], "erase")).toBeNull(); // nothing left to erase
  });

  it("offers to erase a session whose recitation under way has mistakes not saved yet", () => {
    const s = applySitting(newSession(1000), { ayahs: [{ surah: 1, ayah: 1 }], mistakes: [], last: null, seconds: 5 }, 2000);
    putSession(s);
    renderSessions(root, deps);
    expect(button(items()[0], "erase")).toBeNull();
    renderSessions(root, { ...deps, hasLiveMistakes: (id) => id === s.id });
    expect(button(items()[0], "erase")).not.toBeNull();
  });

  it("deletes only on a second tap", () => {
    seed();
    renderSessions(root, deps);
    button(items()[0], "delete").click();
    expect(loadSessions()).toHaveLength(1);
    expect(button(items()[0], "delete").dataset.armed).toBe("true");
    button(items()[0], "delete").click();
    expect(loadSessions()).toHaveLength(0);
    expect(items()).toHaveLength(0);
  });

  it("renames inline: Enter saves, Escape cancels", () => {
    const s = seed("قديم");
    renderSessions(root, deps);
    button(items()[0], "rename").click();
    let input = items()[0].querySelector("input")!;
    expect(input.value).toBe("قديم");
    input.value = "جزء عمّ";
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(getSession(s.id)?.name).toBe("جزء عمّ");
    expect(items()[0].textContent).toContain("جزء عمّ");

    button(items()[0], "rename").click();
    input = items()[0].querySelector("input")!;
    input.value = "لا";
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(getSession(s.id)?.name).toBe("جزء عمّ");
  });
});

describe("formatDuration", () => {
  it("reads in Arabic minutes and hours", () => {
    expect(formatDuration(20)).toBe("أقل من دقيقة");
    expect(formatDuration(600)).toBe("١٠ د");
    expect(formatDuration(3900)).toBe("١ س ٥ د");
  });
});

describe("one row a session (the user's request, 2026-12-13)", () => {
  it("shows its name, where it stopped and its mistakes on one line, the rest folded", () => {
    seed("الأولى", 2000);
    renderSessions(root, deps);
    const card = items()[0].querySelector<HTMLElement>(".session-card")!;
    expect(card.querySelector<HTMLElement>(".session-body")!.hidden).toBe(true);
    const row = card.querySelector(".session-row")!;
    expect(row.querySelector(".session-title")!.textContent).toBe("الأولى");
    expect(row.querySelector(".session-last")!.textContent).toBe("S3 122-122"); // the last ayah, not the whole range
    expect(row.querySelector(".session-count")!.textContent).toMatch(/^[1١]$/);
    // The whole range, the date and time, the lists and the actions are in the fold, not on the row.
    for (const sel of [".session-range", ".session-meta", "[data-mistakes]", ".session-actions"]) {
      expect(row.querySelector(sel)).toBeNull();
      expect(card.querySelector(sel)).not.toBeNull();
    }
  });

  it("continues from a tap on its row, without opening it (the user's request, 2026-12-14)", () => {
    const s = seed();
    renderSessions(root, deps);
    const card = items()[0].querySelector<HTMLElement>(".session-card")!;
    items()[0].querySelector<HTMLElement>(".session-title")!.click();
    expect(deps.onResume).toHaveBeenCalledWith(s.id);
    expect(card.querySelector<HTMLElement>(".session-body")!.hidden).toBe(true);
    items()[0].querySelector<HTMLElement>(".session-last")!.click();
    expect(deps.onResume).toHaveBeenCalledTimes(2);
    expect(card.querySelector<HTMLElement>(".session-body")!.hidden).toBe(true);
  });

  it("has an ⓘ button, not ▶, that opens and closes the details without continuing", () => {
    seed();
    renderSessions(root, deps);
    expect(items()[0].querySelector(".session-go")).toBeNull();
    const card = items()[0].querySelector<HTMLElement>(".session-card")!;
    const info = items()[0].querySelector<HTMLButtonElement>(".session-row .session-info")!;
    expect(info.getAttribute("aria-expanded")).toBe("false");
    info.click();
    expect(card.querySelector<HTMLElement>(".session-body")!.hidden).toBe(false);
    expect(info.getAttribute("aria-expanded")).toBe("true");
    info.click();
    expect(card.querySelector<HTMLElement>(".session-body")!.hidden).toBe(true);
    expect(deps.onResume).not.toHaveBeenCalled();
  });

  it("doesn't continue while its name is being typed", () => {
    seed();
    renderSessions(root, deps);
    items()[0].querySelector<HTMLButtonElement>(".session-info")!.click();
    button(items()[0], "rename").click();
    items()[0].querySelector<HTMLInputElement>(".session-name-input")!.click();
    expect(deps.onResume).not.toHaveBeenCalled();
  });

  it("is a real button that says it continues, with ⓘ a real disclosure (the review, 2026-12-14)", () => {
    seed("الأولى", 2000);
    renderSessions(root, deps);
    const go = button(items()[0], "resume");
    expect(go.tagName).toBe("BUTTON");
    expect(go.getAttribute("aria-label")).toContain("الأولى");
    expect(items()[0].querySelector("summary.session-row, details.session-card")).toBeNull();
    const info = items()[0].querySelector<HTMLButtonElement>(".session-info")!;
    expect(document.getElementById(info.getAttribute("aria-controls")!)).toBe(items()[0].querySelector(".session-body"));
  });

  it("doesn't continue on the tap that ends typing a name", () => {
    seed();
    renderSessions(root, deps);
    items()[0].querySelector<HTMLButtonElement>(".session-info")!.click();
    button(items()[0], "rename").click();
    items()[0].querySelector<HTMLInputElement>(".session-name-input")!.dispatchEvent(new FocusEvent("blur"));
    button(items()[0], "resume").click();
    expect(deps.onResume).not.toHaveBeenCalled();
    expect(items()[0].querySelector<HTMLElement>(".session-body")!.hidden).toBe(false); // its details stay open
  });

  it("doesn't continue on a tap that ends a scroll", () => {
    seed();
    renderSessions(root, deps);
    const go = button(items()[0], "resume");
    go.dispatchEvent(new PointerEvent("pointerdown", { clientX: 10, clientY: 10, bubbles: true }));
    go.dispatchEvent(new MouseEvent("click", { clientX: 10, clientY: 80, bubbles: true }));
    expect(deps.onResume).not.toHaveBeenCalled();
  });

  it("has no count when there are no mistakes, and the date for a place when none was found", () => {
    putSession(applySitting(newSession(1000), { ayahs: [], mistakes: [], last: null, seconds: 30 }, 2000));
    renderSessions(root, deps);
    const row = items()[0].querySelector(".session-row")!;
    expect(row.querySelector(".session-count")).toBeNull();
    expect(row.querySelector(".session-last")!.textContent).not.toBe("");
  });
});

describe("the sessions' own order (the user's request, 2026-12-13)", () => {
  const titles = () => items().map((i) => i.querySelector(".session-title")!.textContent);

  it("is kept once set: continuing a session no longer moves it; a new one comes first", async () => {
    const { setSessionOrder, listedSessions } = await import("../src/sessions");
    const a = seed("أ", 1000), b = seed("ب", 2000), c = seed("ج", 3000);
    expect(listedSessions().map((s) => s.name)).toEqual(["ج", "ب", "أ"]); // none set: most recent first
    setSessionOrder([a.id, c.id, b.id]);
    putSession({ ...getSession(b.id)!, updatedAt: 9000 }); // b continued
    expect(listedSessions().map((s) => s.name)).toEqual(["أ", "ج", "ب"]);
    seed("د", 10000);
    expect(listedSessions().map((s) => s.name)).toEqual(["د", "أ", "ج", "ب"]);
    expect(loadSessions()[0].name).toBe("د"); // ▶ still continues the latest used
  });

  it("moves a session with its handle's arrow keys, and remembers it", () => {
    seed("أ", 1000); seed("ب", 2000); seed("ج", 3000);
    renderSessions(root, deps);
    expect(titles()).toEqual(["ج", "ب", "أ"]);
    const handle = items()[0].querySelector<HTMLElement>(".session-grip")!;
    expect(handle.closest(".session-row")).not.toBeNull();
    handle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(titles()).toEqual(["ب", "ج", "أ"]);
    renderSessions(root, deps);
    expect(titles()).toEqual(["ب", "ج", "أ"]);
    items()[2].querySelector<HTMLElement>(".session-grip")!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    expect(titles()).toEqual(["ب", "أ", "ج"]);
  });

  it("a tap on the handle doesn't open the session", () => {
    seed("أ", 1000);
    renderSessions(root, deps);
    items()[0].querySelector<HTMLElement>(".session-grip")!.click();
    expect(items()[0].querySelector<HTMLElement>(".session-body")!.hidden).toBe(true);
    expect(deps.onResume).not.toHaveBeenCalled();
  });
});

describe("the order, after the review (2026-12-13)", () => {
  it("is not fixed by a tap on the handle that moves nothing", () => {
    seed("أ", 1000); seed("ب", 2000);
    renderSessions(root, deps);
    const g = items()[0].querySelector<HTMLElement>(".session-grip")!;
    g.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, isPrimary: true }));
    document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    expect(localStorage.getItem("tilawati-session-order-hafs")).toBeNull();
  });

  it("forgets a deleted session", async () => {
    const { setSessionOrder, deleteSession } = await import("../src/sessions");
    const a = seed("أ", 1000), b = seed("ب", 2000);
    setSessionOrder([a.id, b.id]);
    deleteSession(a.id);
    expect(JSON.parse(localStorage.getItem("tilawati-session-order-hafs")!)).toEqual([b.id]);
  });

  it("gives the mistakes' count a spoken name", () => {
    seed("أ", 1000);
    renderSessions(root, deps);
    expect(items()[0].querySelector(".session-count")!.getAttribute("role")).toBe("img");
  });
});
