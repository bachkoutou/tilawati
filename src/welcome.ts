/**
 * The welcome: four slides on first open (again from About). What Tilawati does (follows the words, catches a word
 * dropped or changed, a jump to another place), what it doesn't (it is no judge of tajweed), and that the Quran is
 * learnt from a sheikh, face to face. The last slide chooses the mushaf (src/riwayah.ts).
 *
 * The slides are index.html's (#welcome, translated with the page). They scroll sideways with CSS snapping, so a swipe
 * moves them with no code; «التالي» moves them too. Nothing here leaves the device.
 */
import { chooseRiwayah, RIWAYAH } from "./riwayah";

const KEY = "tilawati-welcomed";

export function shouldWelcome(): boolean {
  try {
    return localStorage.getItem(KEY) === null;
  } catch {
    return false; // private mode: no way to remember it was seen, so don't show it at every launch
  }
}

function welcomed(): void {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* private mode */
  }
}

let wired: HTMLDialogElement | null = null;

/** Opens the welcome on its first slide. `reload` loads the page again when another mushaf is chosen. */
export function openWelcome(doc: Document, { reload }: { reload: () => void }): void {
  const dialog = doc.getElementById("welcome") as HTMLDialogElement;
  const slides = [...dialog.querySelectorAll<HTMLElement>(".welcome-slide")];
  const dots = [...dialog.querySelectorAll<HTMLElement>(".welcome-dots span")];
  const q = <T extends HTMLElement>(sel: string) => dialog.querySelector<T>(sel)!;
  let at = 0;

  const show = (i: number, scroll: boolean) => {
    at = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, k) => s.classList.toggle("current", k === at));
    dots.forEach((d, k) => d.classList.toggle("current", k === at));
    const last = at === slides.length - 1;
    q(".welcome-next").hidden = last;
    q(".welcome-skip").hidden = last;
    q(".welcome-start").hidden = !last;
    if (scroll) slides[at].scrollIntoView?.({ behavior: "smooth", block: "nearest", inline: "start" });
  };
  const close = () => {
    welcomed();
    dialog.close();
  };

  if (wired !== dialog) {
    wired = dialog;
    q(".welcome-next").addEventListener("click", () => show(at + 1, true));
    q(".welcome-skip").addEventListener("click", close);
    q(".welcome-start").addEventListener("click", () => {
      const chosen = dialog.querySelector<HTMLInputElement>('input[name="welcome-riwayah"]:checked')?.value;
      close();
      if ((chosen === "hafs" || chosen === "warsh") && chosen !== RIWAYAH) {
        chooseRiwayah(chosen);
        reload();
      }
    });
    dialog.addEventListener("cancel", welcomed); // Escape: seen all the same
    // A swipe: the slide that fills the view is the current one.
    if (typeof IntersectionObserver !== "undefined") {
      const seen = new IntersectionObserver(
        (entries) => {
          for (const e of entries) if (e.isIntersecting) show(slides.indexOf(e.target as HTMLElement), false);
        },
        { root: q(".welcome-track"), threshold: 0.6 },
      );
      for (const s of slides) seen.observe(s);
    }
  }

  for (const r of dialog.querySelectorAll<HTMLInputElement>('input[name="welcome-riwayah"]')) r.checked = r.value === RIWAYAH;
  show(0, false);
  dialog.showModal();
  slides[0].scrollIntoView?.({ block: "nearest", inline: "start" });
}
