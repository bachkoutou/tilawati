/**
 * «تجريبي»: the labels (index.html, .beta-pill) open the note #experimental-note. Browsers with the Popover API do it
 * themselves (popovertarget). Without it (Safari before 17, so iOS 16), the note would show as a loose paragraph and
 * the labels would do nothing: here it is hidden, a tap on a label shows or hides it, and a tap on it hides it.
 */
export function wireBetaNote(doc: Document): void {
  const note = doc.getElementById("experimental-note");
  if (!note || "popover" in HTMLElement.prototype) return;
  note.hidden = true;
  note.classList.add("no-popover");
  for (const b of doc.querySelectorAll<HTMLElement>(".beta-pill")) b.addEventListener("click", () => (note.hidden = !note.hidden));
  note.addEventListener("click", () => (note.hidden = true));
}
