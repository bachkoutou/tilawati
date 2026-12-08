/**
 * The welcome, on first open (again from About), in three steps (the user's request, 2026-12-07):
 * 1. the language, in cards, each in its own language;
 * 2. what Tilawati does (follows the words, catches a word dropped or changed, a jump to another place), what it
 *    doesn't (it is no judge of tajweed), and that the Quran is learnt from a sheikh, face to face: three slides, with
 *    «تخطٍّ» on each;
 * 3. the mushaf (src/riwayah.ts), in cards: the riwayah in the mushaf's font, then its chain.
 * A language or mushaf chosen here is applied by loading the page again (never during a recitation: `busy`); a new
 * language opens the welcome again, in it, on the slides.
 *
 * The slides are index.html's (#welcome, translated with the page). They scroll sideways with CSS snapping, so a swipe
 * moves them with no code; «التالي» moves them too. Nothing here leaves the device.
 */
import { isLang } from "./lang";
import { chooseRiwayah, isRiwayah, RIWAYAH } from "./riwayah";
import { loadSettings, saveSettings } from "./settings";

const KEY = "tilawati-welcomed";
/** Set while the page loads again for a new language: the welcome then reopens on the slides. */
const AT_SLIDES = "tilawati-welcome-slides";
type Step = "lang" | "slides" | "mushaf";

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

/** Shows the welcome again at the next page load, on the slides. */
function welcomeAgain(): void {
  try {
    localStorage.removeItem(KEY);
    localStorage.setItem(AT_SLIDES, "1");
  } catch {
    /* private mode */
  }
}

/** Whether this opening follows a language change (and forgets it: later openings start from the language). */
function afterLanguage(): boolean {
  try {
    const at = localStorage.getItem(AT_SLIDES) !== null;
    localStorage.removeItem(AT_SLIDES);
    return at;
  } catch {
    return false;
  }
}

let wired: HTMLDialogElement | null = null;

/** Opens the welcome on its first step (on the slides after a language change). `reload` loads the page again for
 * another language or mushaf, unless `busy` (a recitation going on). */
export function openWelcome(doc: Document, { reload, busy = () => false }: { reload: () => void; busy?: () => boolean }): void {
  const dialog = doc.getElementById("welcome") as HTMLDialogElement;
  const slides = [...dialog.querySelectorAll<HTMLElement>(".welcome-slide")];
  const dots = [...dialog.querySelectorAll<HTMLElement>(".welcome-dots span")];
  const q = <T extends HTMLElement>(sel: string) => dialog.querySelector<T>(sel)!;
  let at = 0;
  const pageLang = isLang(doc.documentElement.lang) ? doc.documentElement.lang : "ar";
  const cards = (kind: string) => [...dialog.querySelectorAll<HTMLButtonElement>(`.${kind}-card`)];
  const track = q(".welcome-track");
  /** Scrolls the track to a slide by its offset from the first one: the same sum left to right and right to left
   * (where scrollLeft counts down from 0). Safari ignores scrollIntoView in a dialog that is just opening. */
  const slideTo = (i: number, behavior: ScrollBehavior) => {
    const left = slides[i].offsetLeft - slides[0].offsetLeft;
    if (track.scrollTo) track.scrollTo({ left, behavior });
    else track.scrollLeft = left;
  };

  const go = (step: Step) => {
    for (const s of dialog.querySelectorAll<HTMLElement>(".welcome-step")) s.hidden = s.dataset.step !== step;
    if (step === "slides") {
      slideTo(0, "instant");
      show(0, false);
    }
  };
  const show = (i: number, scroll: boolean) => {
    at = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, k) => s.classList.toggle("current", k === at));
    dots.forEach((d, k) => d.classList.toggle("current", k === at));
    if (scroll) slideTo(at, "smooth");
  };
  const close = () => {
    welcomed();
    dialog.close();
  };
  /** During a recitation, a choice isn't dropped without a word: the welcome stays open and says why. */
  const wait = () => (q(".welcome-wait").hidden = false);

  if (wired !== dialog) {
    wired = dialog;
    q(".welcome-next").addEventListener("click", () => (at === slides.length - 1 ? go("mushaf") : show(at + 1, true)));
    q(".welcome-skip").addEventListener("click", () => go("mushaf"));
    for (const c of cards("lang"))
      c.addEventListener("click", () => {
        const lang = c.dataset.value;
        if (!isLang(lang)) return;
        if (lang === pageLang) return go("slides");
        if (busy()) return wait();
        saveSettings({ ...loadSettings(), lang });
        welcomeAgain();
        reload();
      });
    for (const c of cards("mushaf"))
      c.addEventListener("click", () => {
        const chosen = c.dataset.value;
        const other = isRiwayah(chosen) && chosen !== RIWAYAH;
        if (other && busy()) return wait();
        close();
        if (other) {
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
        { root: track, threshold: 0.6 },
      );
      for (const s of slides) seen.observe(s);
    }
  }

  for (const c of cards("lang")) c.setAttribute("aria-pressed", String(c.dataset.value === pageLang));
  for (const c of cards("mushaf")) c.setAttribute("aria-pressed", String(c.dataset.value === RIWAYAH));
  q(".welcome-wait").hidden = true;
  const first: Step = afterLanguage() ? "slides" : "lang";
  // Always from the first slide: the track keeps where it was left when the welcome is opened again.
  go(first);
  slideTo(0, "instant");
  show(0, false);
  dialog.showModal();
  dialog.focus({ preventScroll: true }); // the dialog, not the first card: none should look picked but the page's
  requestAnimationFrame(() => {
    slideTo(0, "instant");
    show(0, false);
  });
}
