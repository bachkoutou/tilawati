import { said } from "./readable";
import { AR, LANG, t } from "./tilawa-demo/i18n";
import { ayahNumber } from "./riwayah";
import { ayahRuns, deleteSession, loadSessions, renameSession, type SavedMistake, type SessionRecord } from "./sessions";

/** What the list needs from the app: names and words from the Quran text, and how to resume. */
export interface SessionsDeps {
  /** "آل عمران ١٢١–١٥٣" for a run of ayahs. */
  runLabel(run: { surah: number; from: number; to: number }): string;
  /** The mushaf word a mistake is on. */
  wordText(m: SavedMistake): string;
  /** "كلمة ناقصة" for an error class. */
  mistakeLabel(errorClass: string): string;
  /** A Hafs reading's rule, named (النقل, فرش الحروف…). */
  ruleLabel?(rule: string): string;
  /** Called inside the tap: iOS needs it to open the microphone. */
  onResume(id: string): void;
  /** Opens the session in the mushaf, on the page of this mistake, every mistake in red. */
  onReview(id: string, m: SavedMistake): void;
  /** Erases the session's mistakes (and a running take's, if it is this session). */
  onErase(id: string): void;
  /** Whether a recitation of this session under way has mistakes not saved yet. */
  hasLiveMistakes?(id: string): boolean;
}

/** Arabic-Indic digits in Arabic, Western ones otherwise. */
const digits = (n: number) => (AR ? String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d]) : String(n));

export function formatDuration(seconds: number): string {
  const min = Math.floor(seconds / 60);
  if (min < 1) return t("under a minute", "أقل من دقيقة", "moins d'une minute");
  const h = Math.floor(min / 60), m = min % 60;
  if (!AR) return h ? `${h} h ${m} min` : `${m} min`;
  return h ? `${digits(h)} س ${digits(m)} د` : `${digits(m)} د`;
}

function formatDate(ms: number): string {
  try {
    return new Date(ms).toLocaleString(LANG, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
  }
}

/** The counted noun after a number (3 and over): plural to 10, accusative singular from 11 to 99 of each hundred, singular after a round hundred. */
function arabicCount(n: number, plural: string, accusative: string, singular: string): string {
  const r = n % 100;
  if (r >= 3 && r <= 10) return plural;
  if (r === 0 || r <= 2) return n >= 100 ? singular : plural;
  return accusative;
}

function warningCount(n: number): string {
  if (LANG === "en") return n === 1 ? "1 warning" : `${n} warnings`;
  if (LANG === "fr") return n === 1 ? "1 alerte" : `${n} alertes`;
  if (n === 1) return "تنبيه واحد";
  if (n === 2) return "تنبيهان";
  return `${digits(n)} ${arabicCount(n, "تنبيهات", "تنبيهًا", "تنبيه")}`;
}

function mistakeCount(n: number): string {
  if (LANG === "en") return n === 0 ? "no mistakes" : n === 1 ? "1 mistake" : `${n} mistakes`;
  if (LANG === "fr") return n === 0 ? "aucune erreur" : n === 1 ? "1 erreur" : `${n} erreurs`;
  if (n === 0) return "بلا أخطاء";
  if (n === 1) return "خطأ واحد";
  if (n === 2) return "خطآن";
  return `${digits(n)} ${arabicCount(n, "أخطاء", "خطأً", "خطأ")}`;
}

export const sessionTitle = (s: SessionRecord) => s.name || t(`Session ${formatDate(s.createdAt)}`, `جلسة ${formatDate(s.createdAt)}`, `Séance ${formatDate(s.createdAt)}`);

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
    root.replaceChildren(el("li", { className: "sessions-empty" }, t("No sessions yet. Start a recitation and it will be saved here.", "لا جلسات بعد. ابدأ تلاوة وستُحفظ هنا.", "Pas encore de séance. Commencez une récitation, elle sera enregistrée ici.")));
    return;
  }
  root.replaceChildren(...sessions.map((s) => item(s)));

  function item(s: SessionRecord): HTMLLIElement {
    const title = el("h3", { className: "session-title" }, sessionTitle(s));
    const runs = ayahRuns(s.ayahs).map(deps.runLabel);
    const meta = el("p", { className: "session-meta" },
      `${formatDate(s.updatedAt)} · ${formatDuration(s.seconds)} · ${mistakeCount(s.mistakes.length)}${s.warnings.length ? ` · ${warningCount(s.warnings.length)}` : ""}`);
    const range = el("p", { className: "session-range" }, runs.length ? runs.join(t(", ", "، ", ", ")) : t("No place found yet", "لم يُحدَّد موضع بعد", "Aucun passage trouvé encore"));

    // Each mistake (and each harakat warning) opens its page in the mushaf, in mushaf order.
    const list = (all: SavedMistake[], summary: string, data: string, warn: boolean) => {
      const ordered = [...all].sort((a, b) => a.surah - b.surah || a.ayah - b.ayah || a.word - b.word);
      const d = el("details", { className: `session-mistakes${warn ? " session-warnings" : ""}`, data: { [data]: "" } },
        el("summary", {}, summary),
        el("ol", {}, ...ordered.map((m) => {
          // What the model heard there, beside what is written: the reciter's slip, or the model's.
          const h = said(m.expected, m.heard);
          const heard = h.heard && h.heard !== h.expected
            ? [el("span", { className: "session-heard" }, ` · ${t("heard", "سُمِع", "entendu")} `, el("b", { lang: "ar" }, h.heard))]
            : [];
          const b = el("button", { type: "button", className: "session-mistake", data: { action: "review" } },
            el("span", { className: "session-word", lang: "ar" }, deps.wordText(m)),
            ` ${digits(m.surah)}:${digits(ayahNumber(m.surah, m.ayah))} · ${deps.mistakeLabel(m.errorClass)}${m.rule && deps.ruleLabel ? ` · ${deps.ruleLabel(m.rule)}` : ""}`, ...heard);
          b.addEventListener("click", () => deps.onReview(s.id, m));
          return el("li", {}, b);
        })));
      if (!all.length) d.hidden = true;
      return d;
    };
    const mistakes = list(s.mistakes, t("Mistakes: tap a word to see it in the mushaf", "الأخطاء: اضغط كلمةً لتراها في المصحف", "Erreurs : touchez un mot pour le voir dans le mushaf"), "mistakes", false);
    const warnings = list(s.warnings, t("Harakat and madd warnings (experimental)", "تنبيهات التشكيل والمد (تجريبي)", "Alertes de harakat et de madd (expérimental)"), "warnings", true);

    const resume = el("button", { type: "button", className: "session-btn session-resume", textContent: t("Continue", "متابعة", "Continuer"), data: { action: "resume" } });
    resume.addEventListener("click", () => deps.onResume(s.id));

    const rename = el("button", { type: "button", className: "session-btn", textContent: t("Rename", "إعادة تسمية", "Renommer"), data: { action: "rename" } });
    rename.addEventListener("click", () => {
      const input = el("input", { type: "text", value: s.name, className: "session-name-input", placeholder: t("Session name", "اسم الجلسة", "Nom de la séance") });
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

    const del = twoTap("delete", "session-delete", t("Delete", "حذف", "Supprimer"), t("Tap again to delete", "اضغط مجددًا للحذف", "Touchez encore pour supprimer"), () => deleteSession(s.id));
    const erasable = s.mistakes.length > 0 || s.warnings.length > 0 || !!deps.hasLiveMistakes?.(s.id);
    const erase = erasable ? [twoTap("erase", "session-erase", t("Erase mistakes", "مسح الأخطاء", "Effacer les erreurs"), t("Tap again to erase", "اضغط مجددًا للمسح", "Touchez encore pour effacer"), () => deps.onErase(s.id))] : [];

    return el("li", { className: "session", data: { session: s.id } },
      title, range, meta, mistakes, warnings, el("div", { className: "session-actions" }, resume, rename, ...erase, del));
  }

  /** A button that acts on a second tap within 4 s, then shows the list again. */
  function twoTap(action: string, className: string, label: string, armed: string, act: () => void): HTMLButtonElement {
    const b = el("button", { type: "button", className: `session-btn ${className}`, textContent: label, data: { action } });
    let disarm = 0;
    b.addEventListener("click", () => {
      if (b.dataset.armed === "true") {
        clearTimeout(disarm);
        act();
        renderSessions(root, deps);
        return;
      }
      b.dataset.armed = "true";
      b.textContent = armed;
      disarm = window.setTimeout(() => { delete b.dataset.armed; b.textContent = label; }, 4000);
    });
    return b;
  }
}
