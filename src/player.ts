/**
 * Tilawati: the player under the mushaf (the user's request, 2026-12-07). Its main button pauses the recitation (the
 * take ends and is saved, the page stays as it was) and continues it (the same session, from where it stopped), on the
 * same screen. The session's notes (the words worth a second look) don't open when it pauses: they wait behind their
 * own button, which says how many there are.
 */
import { AR, t } from "./tilawa-demo/i18n";

const digits = (n: number) => (AR ? String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d]) : String(n));

/** The main button: ❚❚ while listening, ▶ once paused. */
export function setPaused(doc: Document, paused: boolean): void {
  const b = doc.getElementById("btn-stop")!;
  b.dataset.state = paused ? "paused" : "listening";
  const label = paused ? t("Continue", "تابِع", "Continuer") : t("Pause", "إيقاف مؤقت", "Pause");
  b.setAttribute("aria-label", label);
  b.title = label;
}

let open = false;

/** After the list changed: the count on the button, and the list shown only when opened and not empty. */
export function refreshNotes(doc: Document): void {
  const n = doc.getElementById("notes")!.childElementCount;
  const b = doc.getElementById("btn-notes") as HTMLButtonElement;
  if (!n) open = false;
  b.querySelector(".notes-count")!.textContent = n ? digits(n) : "";
  b.disabled = !n;
  b.setAttribute("aria-expanded", String(open));
  doc.getElementById("notes-wrap")!.hidden = !open;
}

export function toggleNotes(doc: Document): void {
  open = !open;
  refreshNotes(doc);
}

/** Empties the list (erased, or another session begins): closed. */
export function clearNotes(doc: Document): void {
  doc.getElementById("notes")!.replaceChildren();
  open = false;
  refreshNotes(doc);
}

/**
 * Whether the mushaf is in reading mode (one page, in focus) for a view. Reciting, paused and ready, it is. On the way
 * into a take (loading, the microphone's wait) only when ▶ continues after a pause, so that neither zooms out to two
 * pages nor back in (the user's request, 2026-12-11); any other start is as before, and a failure never is.
 */
export function readingMode(view: string, continuing: boolean): boolean {
  if (view === "listening" || view === "ready" || view === "paused") return true;
  if (view === "loading" || view === "mic-pending") return continuing;
  return false;
}
