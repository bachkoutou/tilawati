/**
 * The sensitivity panel's screen (the test bench's Settings, src/tune.ts): a slider or a choice per setting, with what
 * it does, saved as it changes and applied on reload; "copy" gives the changed values to send back.
 */
import { changed, GROUPS, PARAMS, tunedFrom, type Param } from "./tune";

export interface TuneDeps {
  /** The saved values. */
  values: Record<string, unknown>;
  save: (values: Record<string, number>) => void;
  /** Reloads the app so the saved values apply, back on the panel at this setting ("" for the top). */
  reload: (key: string) => void;
}

const DIGITS = "٠١٢٣٤٥٦٧٨٩";
const shown = (p: Param, v: number) =>
  p.choices?.find(([x]) => x === v)?.[1] ?? (p.key === "app.confirmMs" && v === 0 ? "بعد الكلمة التالية" : null) ??
  String(Number(v.toFixed(2))).replace(/[0-9]/g, (d) => DIGITS[+d]).replace(".", "٫");

/**
 * One setting at a time: moving a slider is a draft (marked «لم يُحفظ»); its own «احفظ» keeps that setting alone and
 * reloads so it applies, its «الأصل» puts it back. The settings changed are listed at the top, by name.
 */
export function renderTune(card: HTMLElement, deps: TuneDeps) {
  const saved: Record<string, number> = {};
  for (const p of PARAMS) saved[p.key] = tunedFrom(deps.values, p.key);
  const el = <T extends HTMLElement = HTMLElement>(tag: string, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): T => {
    const e = Object.assign(document.createElement(tag), props) as T;
    e.append(...kids);
    return e;
  };
  const keep = (key: string, v: number) => {
    saved[key] = v;
    deps.save(changed(saved));
    deps.reload(key);
  };

  const form = el<HTMLFormElement>("form", { className: "passage-form tune" });
  form.onsubmit = () => false;
  for (const [group, title] of GROUPS) {
    form.append(el("h4", {}, title));
    for (const p of PARAMS.filter((x) => x.group === group)) {
      const out = el("output", { hidden: !!p.choices }); // a choice shows its value itself
      const input = p.choices
        ? el<HTMLSelectElement>("select", {}, ...p.choices.map(([v, label]) => el("option", { value: String(v) }, label)))
        : el<HTMLInputElement>("input", { type: "range", min: String(p.min), max: String(p.max), step: String(p.step) });
      input.dataset.key = p.key;
      input.value = String(saved[p.key]);
      out.textContent = shown(p, saved[p.key]);
      const state = el("span", { className: "tune-state" });
      const save = el<HTMLButtonElement>("button", { className: "secondary-btn tune-save", type: "button", disabled: true }, "احفظ وجرّب");
      const reset = el<HTMLButtonElement>("button", { className: "secondary-btn tune-reset", type: "button", disabled: saved[p.key] === p.def }, "الأصل");
      const row = el("div", { className: "tune-row" },
        el("label", {}, el("span", {}, p.name, " "), out, input),
        el("p", { className: "tune-help" }, p.help, ` (الأصل: ${shown(p, p.def)})`),
        el("div", { className: "tune-row-actions" }, save, reset, state));
      row.dataset.row = p.key;
      const mark = () => {
        const draft = Number(input.value) !== saved[p.key];
        row.classList.toggle("draft", draft);
        row.classList.toggle("tuned", saved[p.key] !== p.def);
        save.disabled = !draft;
        reset.disabled = !draft && saved[p.key] === p.def;
        state.textContent = draft ? "لم يُحفظ" : saved[p.key] !== p.def ? `محفوظ: ${shown(p, saved[p.key])}` : "";
      };
      input.addEventListener("input", () => {
        out.textContent = shown(p, Number(input.value));
        mark();
      });
      save.onclick = () => keep(p.key, Number(input.value));
      reset.onclick = () => keep(p.key, p.def);
      mark();
      form.append(row);
    }
  }

  const list = Object.keys(changed(saved)).map((k) => PARAMS.find((p) => p.key === k)!);
  const summary = el("p", { id: "tune-changed", className: "tune-changed" },
    list.length ? `غيّرت ${list.length === 1 ? "إعدادًا واحدًا" : `${list.length} إعدادات`}: ${list.map((p) => `${p.name} (${shown(p, saved[p.key])})`).join("، ")}.` : "كل الإعدادات على الأصل.");
  const text = el<HTMLTextAreaElement>("textarea", { id: "tune-text", className: "diag-text", rows: 4, readOnly: true, hidden: true });
  const copy = el("button", { id: "tune-copy", className: "secondary-btn", type: "button" }, "انسخ القيم المحفوظة");
  const resetAll = el("button", { id: "tune-reset-all", className: "secondary-btn", type: "button" }, "أعد الكل إلى الأصل");
  copy.onclick = () => {
    text.value = JSON.stringify(changed(saved), null, 1);
    text.hidden = false;
    text.select();
    void navigator.clipboard?.writeText(text.value).catch(() => {});
  };
  resetAll.onclick = () => {
    deps.save({});
    deps.reload("");
  };
  card.replaceChildren(
    el("h3", {}, "ضبط الحساسية (نسخة التجربة)"),
    el("p", {}, "جرّب إعدادًا واحدًا في كل مرة: حرّكه، ثم «احفظ وجرّب» (يُعاد تحميل التطبيق ويعود إلى هنا)، واقرأ. إن لم يعجبك، «الأصل» يعيده وحده. إذا وجدت ما يناسبك اضغط «انسخ القيم المحفوظة» وأرسلها. هذه الإعدادات في نسخة التجربة فقط."),
    summary,
    el("div", { className: "tune-actions" }, copy, resetAll),
    text,
    form,
  );
}
