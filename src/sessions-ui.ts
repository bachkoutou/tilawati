import { ayahRuns, deleteSession, loadSessions, renameSession, type SavedMistake, type SessionRecord } from "./sessions";

/** What the list needs from the app: names and words from the Quran text, and how to resume. */
export interface SessionsDeps {
  /** "آل عمران ١٢١–١٥٣" for a run of ayahs. */
  runLabel(run: { surah: number; from: number; to: number }): string;
  /** The mushaf word a mistake is on. */
  wordText(m: SavedMistake): string;
  /** "كلمة ناقصة" for an error class. */
  mistakeLabel(errorClass: string): string;
  /** Called inside the tap: iOS needs it to open the microphone. */
  onResume(id: string): void;
}

const digits = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d]);

export function formatDuration(seconds: number): string {
  const min = Math.floor(seconds / 60);
  if (min < 1) return "أقل من دقيقة";
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${digits(h)} س ${digits(m)} د` : `${digits(m)} د`;
}

function formatDate(ms: number): string {
  try {
    return new Date(ms).toLocaleString("ar", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
  }
}

function mistakeCount(n: number): string {
  if (n === 0) return "بلا أخطاء";
  if (n === 1) return "خطأ واحد";
  if (n === 2) return "خطآن";
  return `${digits(n)} ${n <= 10 ? "أخطاء" : "خطأً"}`;
}

export const sessionTitle = (s: SessionRecord) => s.name || `جلسة ${formatDate(s.createdAt)}`;

type Props = { className?: string; textContent?: string; type?: string; value?: string; placeholder?: string; lang?: string; data?: Record<string, string> };
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const { data, ...rest } = props;
  const e: HTMLElementTagNameMap[K] = document.createElement(tag);
  Object.assign(e, rest);
  for (const [k, v] of Object.entries(data ?? {})) e.dataset[k] = v;
  e.append(...kids);
  return e;
}

/** The sessions list, rendered into `root` (an <ol>), re-rendered after a rename or a delete. */
export function renderSessions(root: HTMLElement, deps: SessionsDeps): void {
  const sessions = loadSessions();
  if (!sessions.length) {
    root.replaceChildren(el("li", { className: "sessions-empty" }, "لا جلسات بعد. ابدأ تلاوة وستُحفظ هنا."));
    return;
  }
  root.replaceChildren(...sessions.map((s) => item(s)));

  function item(s: SessionRecord): HTMLLIElement {
    const title = el("h3", { className: "session-title" }, sessionTitle(s));
    const runs = ayahRuns(s.ayahs).map(deps.runLabel);
    const meta = el("p", { className: "session-meta" },
      `${formatDate(s.updatedAt)} · ${formatDuration(s.seconds)} · ${mistakeCount(s.mistakes.length)}`);
    const range = el("p", { className: "session-range" }, runs.length ? runs.join("، ") : "لم يُحدَّد موضع بعد");

    const mistakes = el("details", { className: "session-mistakes", data: { mistakes: "" } },
      el("summary", {}, "الكلمات"),
      el("ol", {}, ...s.mistakes.map((m) => el("li", {},
        el("span", { className: "session-word", lang: "ar" }, deps.wordText(m)),
        ` ${digits(m.surah)}:${digits(m.ayah)} · ${deps.mistakeLabel(m.errorClass)}`))));
    if (!s.mistakes.length) mistakes.hidden = true;

    const resume = el("button", { type: "button", className: "session-btn session-resume", textContent: "متابعة", data: { action: "resume" } });
    resume.addEventListener("click", () => deps.onResume(s.id));

    const rename = el("button", { type: "button", className: "session-btn", textContent: "إعادة تسمية", data: { action: "rename" } });
    rename.addEventListener("click", () => {
      const input = el("input", { type: "text", value: s.name, className: "session-name-input", placeholder: "اسم الجلسة" });
      let done = false;
      const finish = (save: boolean) => {
        if (done) return;
        done = true;
        if (save) renameSession(s.id, input.value);
        renderSessions(root, deps);
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") finish(true);
        else if (e.key === "Escape") finish(false);
      });
      input.addEventListener("blur", () => finish(true));
      title.replaceWith(input);
      input.focus();
    });

    const del = el("button", { type: "button", className: "session-btn session-delete", textContent: "حذف", data: { action: "delete" } });
    let disarm = 0;
    del.addEventListener("click", () => {
      if (del.dataset.armed === "true") {
        clearTimeout(disarm);
        deleteSession(s.id);
        renderSessions(root, deps);
        return;
      }
      del.dataset.armed = "true";
      del.textContent = "اضغط مجددًا للحذف";
      disarm = window.setTimeout(() => { delete del.dataset.armed; del.textContent = "حذف"; }, 4000);
    });

    return el("li", { className: "session", data: { session: s.id } },
      title, range, meta, mistakes, el("div", { className: "session-actions" }, resume, rename, del));
  }
}
