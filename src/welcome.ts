/**
 * The welcome: four slides on first open (again from About). What Tilawati does (follows the words, catches a word
 * dropped or changed, a jump to another place), what it doesn't (it is no judge of tajweed), and that the Quran is
 * learnt from a sheikh, face to face. Above the slides, the logo, the name and the language; the last slide chooses
 * the mushaf (src/riwayah.ts). A language or mushaf chosen here is applied by loading the page again (never during a
 * recitation: `busy`); a new language opens the welcome again, in it.
 *
 * The slides are index.html's (#welcome, translated with the page). They scroll sideways with CSS snapping, so a swipe
 * moves them with no code; «التالي» moves them too. Nothing here leaves the device.
 */
import { isLang } from "./lang";
import { chooseRiwayah, isRiwayah, RIWAYAH } from "./riwayah";
import { loadSettings, saveSettings } from "./settings";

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

/** Shows the welcome again at the next page load. */
function welcomeAgain(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}

let wired: HTMLDialogElement | null = null;

/** Opens the welcome on its first slide. `reload` loads the page again for another language or mushaf, unless
 * `busy` (a recitation going on). */
export function openWelcome(doc: Document, { reload, busy = () => false }: { reload: () => void; busy?: () => boolean }): void {
  const dialog = doc.getElementById("welcome") as HTMLDialogElement;
  const slides = [...dialog.querySelectorAll<HTMLElement>(".welcome-slide")];
  const dots = [...dialog.querySelectorAll<HTMLElement>(".welcome-dots span")];
  const q = <T extends HTMLElement>(sel: string) => dialog.querySelector<T>(sel)!;
  let at = 0;
  const pageLang = isLang(doc.documentElement.lang) ? doc.documentElement.lang : "ar";
  const langs = () => [...dialog.querySelectorAll<HTMLInputElement>('input[name="welcome-lang"]')];
  const track = q(".welcome-track");
  /** Scrolls the track to a slide by its offset from the first one: the same sum left to right and right to left
   * (where scrollLeft counts down from 0). Safari ignores scrollIntoView in a dialog that is just opening. */
  const slideTo = (i: number, behavior: ScrollBehavior) => {
    const left = slides[i].offsetLeft - slides[0].offsetLeft;
    if (track.scrollTo) track.scrollTo({ left, behavior });
    else track.scrollLeft = left;
  };

  const show = (i: number, scroll: boolean) => {
    at = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, k) => s.classList.toggle("current", k === at));
    dots.forEach((d, k) => d.classList.toggle("current", k === at));
    const last = at === slides.length - 1;
    q(".welcome-next").hidden = last;
    q(".welcome-skip").hidden = last;
    q(".welcome-start").hidden = !last;
    if (scroll) slideTo(at, "smooth");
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
      const other = isRiwayah(chosen) && chosen !== RIWAYAH;
      // During a recitation, the choice isn't dropped without a word: the welcome stays open and says why.
      if (other && busy()) return void (q(".welcome-wait").hidden = false);
      close();
      if (other) {
        chooseRiwayah(chosen);
        reload();
      }
    });
    dialog.addEventListener("cancel", welcomed); // Escape: seen all the same
    // A click, not a change: tapping the language already shown (guessed from the browser) does nothing.
    for (const r of langs())
      r.addEventListener("click", () => {
        if (!isLang(r.value) || r.value === pageLang) return;
        if (busy()) {
          for (const o of langs()) o.checked = o.value === pageLang;
          q(".welcome-wait").hidden = false;
          return;
        }
        saveSettings({ ...loadSettings(), lang: r.value });
        welcomeAgain();
        reload();
      });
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
  for (const r of langs()) r.checked = r.value === pageLang;
  q(".welcome-wait").hidden = true;
  // Always from the first slide: the track keeps where it was left when the welcome is opened again.
  slideTo(0, "instant");
  show(0, false);
  dialog.showModal();
  dialog.focus({ preventScroll: true }); // the dialog, not the first language: none should look picked but the page's
  slideTo(0, "instant");
  requestAnimationFrame(() => {
    slideTo(0, "instant");
    show(0, false);
  });
}
