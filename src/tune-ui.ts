/**
 * The sensitivity panel's screen (the test bench's Settings, src/tune.ts): a slider or a choice per setting, with what
 * it does, saved as it changes and applied on reload; "copy" gives the changed values to send back.
 */
import { changed, GROUPS, PARAMS, tunedFrom, type Param } from "./tune";

export interface TuneDeps {
  values: Record<string, unknown>;
  save: (values: Record<string, number>) => void;
  reload: () => void;
}

const DIGITS = "٠١٢٣٤٥٦٧٨٩";
const shown = (p: Param, v: number) =>
  p.choices?.find(([x]) => x === v)?.[1] ?? (p.key === "app.confirmMs" && v === 0 ? "بعد الكلمة التالية" : null) ?? String(Number(v.toFixed(2))).replace(/[0-9]/g, (d) => DIGITS[+d]).replace(".", "٫");

export function renderTune(card: HTMLElement, deps: TuneDeps) {
  const values: Record<string, number> = {};
  for (const p of PARAMS) values[p.key] = tunedFrom(deps.values, p.key);
  const el = <T extends HTMLElement = HTMLElement>(tag: string, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): T => {
    const e = Object.assign(document.createElement(tag), props) as T;
    e.append(...kids);
    return e;
  };

  const controls: { p: Param; input: HTMLInputElement | HTMLSelectElement; out: HTMLElement }[] = [];
  const form = el<HTMLFormElement>("form", { className: "passage-form tune" });
  form.onsubmit = () => false;
  for (const [group, title] of GROUPS) {
    form.append(el("h4", {}, title));
    for (const p of PARAMS.filter((x) => x.group === group)) {
      const out = el("output", { hidden: !!p.choices }); // a choice shows its value itself
      let input: HTMLInputElement | HTMLSelectElement;
      if (p.choices) {
        input = el<HTMLSelectElement>("select", {}, ...p.choices.map(([v, label]) => el("option", { value: String(v) }, label)));
      } else {
        input = el<HTMLInputElement>("input", { type: "range", min: String(p.min), max: String(p.max), step: String(p.step) });
      }
      input.dataset.key = p.key;
      input.addEventListener("input", () => {
        values[p.key] = Number(input.value);
        out.textContent = shown(p, values[p.key]);
        row.classList.toggle("tuned", values[p.key] !== p.def);
        deps.save(changed(values));
      });
      const row = el("div", { className: "tune-row" },
        el("label", {}, el("span", {}, p.name, " "), out, input),
        el("p", { className: "tune-help" }, p.help, ` (الأصل: ${shown(p, p.def)})`));
      form.append(row);
      controls.push({ p, input, out });
    }
  }
  const sync = () => {
    for (const { p, input, out } of controls) {
      input.value = String(values[p.key]);
      out.textContent = shown(p, values[p.key]);
      input.closest(".tune-row")!.classList.toggle("tuned", values[p.key] !== p.def);
    }
  };

  const text = el<HTMLTextAreaElement>("textarea", { id: "tune-text", className: "diag-text", rows: 4, readOnly: true, hidden: true });
  const apply = el("button", { id: "tune-apply", className: "secondary-btn", type: "button" }, "طبّق (يعيد تحميل التطبيق)");
  const copy = el("button", { id: "tune-copy", className: "secondary-btn", type: "button" }, "انسخ القيم");
  const reset = el("button", { id: "tune-reset", className: "secondary-btn", type: "button" }, "أعد الكل إلى الأصل");
  apply.onclick = () => deps.reload();
  copy.onclick = () => {
    text.value = JSON.stringify(changed(values), null, 1);
    text.hidden = false;
    text.select();
    void navigator.clipboard?.writeText(text.value).catch(() => {});
  };
  reset.onclick = () => {
    for (const p of PARAMS) values[p.key] = p.def;
    deps.save({});
    sync();
  };
  sync();
  card.replaceChildren(
    el("h3", {}, "ضبط الحساسية (نسخة التجربة)"),
    el("p", {}, "جرّب، ثم اضغط «طبّق» ليُعاد تحميل التطبيق بالقيم الجديدة، واقرأ. إذا وجدت ما يناسبك اضغط «انسخ القيم» وأرسلها. هذه الإعدادات في نسخة التجربة فقط."),
    form,
    el("div", { className: "tune-actions" }, apply, copy, reset),
    text,
  );
}
