import { beforeEach, describe, expect, it, vi } from "vitest";
import { applySitting, getSession, loadSessions, newSession, putSession } from "../src/sessions";
import { formatDuration, renderSessions, type SessionsDeps } from "../src/sessions-ui";

let root: HTMLElement;
let deps: SessionsDeps & { onResume: ReturnType<typeof vi.fn> };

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
    onResume: vi.fn(),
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
