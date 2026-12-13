/**
 * Tilawati: the player's checking button (the user's request, 2026-12-10). Everything about the mistakes is here
 * (2026-12-13): the session's list (its count on the button too, src/player.ts), then four switches above it: checking the mistakes, the beep, stopping at a mistake, and the orange warnings (2026-12-11; hidden
 * on Qalun). Checking off, Tilawati only follows the reciter (no red, no orange, no beep, no stop); the beep off, it still
 * checks, in silence. The button's icon says how it checks: with the beep, silently, or not at all (not the orange).
 */
import { t } from "./tilawa-demo/i18n";

export interface CheckChoice {
  checkOn: boolean;
  beepOn: boolean;
  /** After a mistake: hold on its word until recited again ("stop"), or carry on (the same setting as in Settings). */
  onMistake: "stop" | "continue";
  /** The orange warnings (harakat and madd heard wrong): on Hafs Settings' own choice, on Warsh the madd timing. */
  orangeOn: boolean;
}
export type CheckMode = "beep" | "silent" | "off";

export function checkMode(s: Pick<CheckChoice, "checkOn" | "beepOn">): CheckMode {
  return !s.checkOn ? "off" : s.beepOn ? "beep" : "silent";
}

const LABELS: Record<CheckMode, () => string> = {
  beep: () => t("Checking mistakes, with a beep", "تصحيح الأخطاء مع الصفّارة", "Correction des erreurs, avec bip"),
  silent: () => t("Checking mistakes, without a beep", "تصحيح الأخطاء دون صفّارة", "Correction des erreurs, sans bip"),
  off: () => t("Mistakes not checked: only following", "لا تصحيح للأخطاء: متابعة فقط", "Erreurs non corrigées : suivi seulement"),
};

/**
 * Whether the take heeds a checker event. Checking off, nothing new: no new mistake, and no new state (confirmed) of
 * one already shown; only taking one back goes through. Nothing is turned away for good, so checking on again later
 * hears the mistakes still being judged.
 */
export function heedsChecker(checkOn: boolean, kept: boolean, state: string): boolean {
  return checkOn || (kept && state !== "suspected" && state !== "confirmed");
}

/** The button's icon and name, and the switches, as the choice stands. */
export function renderCheck(doc: Document, s: CheckChoice): void {
  const b = doc.getElementById("btn-check")!;
  const mode = checkMode(s);
  b.dataset.mode = mode;
  b.setAttribute("aria-label", LABELS[mode]());
  b.title = LABELS[mode]();
  (doc.getElementById("check-on") as HTMLInputElement).checked = s.checkOn;
  const beep = doc.getElementById("check-beep") as HTMLInputElement;
  beep.checked = s.beepOn;
  beep.disabled = !s.checkOn; // no mistakes, no beep and no stop
  const stop = doc.getElementById("check-stop") as HTMLInputElement;
  stop.checked = s.onMistake === "stop";
  stop.disabled = !s.checkOn;
  const orange = doc.getElementById("check-orange") as HTMLInputElement;
  orange.checked = s.orangeOn;
  orange.disabled = !s.checkOn;
  // Settings: the same two choices, greyed out the same way, with a line saying why.
  const settingsBeep = doc.getElementById("beep-on") as HTMLInputElement | null;
  if (settingsBeep) settingsBeep.disabled = !s.checkOn;
  for (const r of doc.querySelectorAll<HTMLInputElement>('input[name="on-mistake"]')) r.disabled = !s.checkOn;
  for (const n of doc.querySelectorAll<HTMLElement>(".check-off-note")) n.hidden = s.checkOn;
}

export function closeCheckMenu(doc: Document): void {
  doc.getElementById("check-menu")!.hidden = true;
  doc.getElementById("btn-check")!.setAttribute("aria-expanded", "false");
  doc.body.classList.remove("check-open");
}

/** Wires the button and its switches; onChange runs after each switch, the choice already updated. */
export function bindCheckMenu(doc: Document, s: CheckChoice, onChange: () => void): void {
  const b = doc.getElementById("btn-check")!, menu = doc.getElementById("check-menu")!;
  renderCheck(doc, s);
  closeCheckMenu(doc);
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = menu.hidden;
    menu.hidden = !open;
    // One pop-up at a time: the bar's More menu closes.
    if (open) {
      const more = doc.getElementById("more-menu");
      if (more) more.hidden = true;
      doc.getElementById("tab-more")?.setAttribute("aria-expanded", "false");
    }
    b.setAttribute("aria-expanded", String(open));
    // Open, the player comes in front of the page's hint, which steps aside (it covered the switches on the iPhone).
    doc.body.classList.toggle("check-open", open);
  });
  menu.addEventListener("click", (e) => e.stopPropagation());
  doc.addEventListener("click", () => closeCheckMenu(doc));
  doc.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCheckMenu(doc); });
  const on = doc.getElementById("check-on") as HTMLInputElement, beep = doc.getElementById("check-beep") as HTMLInputElement;
  on.addEventListener("change", () => {
    s.checkOn = on.checked;
    renderCheck(doc, s);
    onChange();
  });
  beep.addEventListener("change", () => {
    s.beepOn = beep.checked;
    renderCheck(doc, s);
    onChange();
  });
  const stop = doc.getElementById("check-stop") as HTMLInputElement;
  stop.addEventListener("change", () => {
    s.onMistake = stop.checked ? "stop" : "continue";
    renderCheck(doc, s);
    onChange();
  });
  const orange = doc.getElementById("check-orange") as HTMLInputElement;
  orange.addEventListener("change", () => {
    s.orangeOn = orange.checked;
    renderCheck(doc, s);
    onChange();
  });
}
