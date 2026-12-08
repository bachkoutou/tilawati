/**
 * Tilawati: the mushaf's index (the user's request, 2026-12-07): start reciting from a surah, a juz', or on Warsh and
 * Qalun an eighth of a hizb (thumn: Warsh is read by athman). It opens from its own button (the top of reading mode,
 * and the More menu), never from the bar.
 *
 * The places come from the mushaf's own files: the first ayah of each juz' (mushaf.json `juz`), and of each eighth the
 * KFGQPC text marks with ۞ (`athman`, written by riwayat's tools/tilawati_files.py). The athman are listed by their
 * first words under their juz', as the classic indexes do: some eighths start a surah, unmarked in the text, so their
 * numbers (which hizb, which eighth) can't be told for sure.
 */
import { ayahNumber } from "./riwayah";
import { AR, t } from "./tilawa-demo/i18n";
import type { QuranText } from "./tilawa-demo/lib/quran-words";

export interface IndexEntry {
  /** The surah's name, or the place's first words. */
  label: string;
  /** Where it is: "البقرة ٢٥، ص ٤". */
  detail: string;
  /** The surah's number, the juz' number, or the thumn's order in its juz'. */
  number: number;
  surah: number;
  ayah: number;
  /** The ayah's place in the mushaf's order (mushaf.index). */
  index: number;
  page: number;
}

export interface MushafIndex {
  surahs: IndexEntry[];
  juz: IndexEntry[];
  /** Warsh and Qalun: the athman by juz'; null where the mushaf's files have none (Hafs). */
  athman: { juz: number; entries: IndexEntry[] }[] | null;
}

/** Between a place's parts: «،» in Arabic (a middle dot beside Arabic digits reads as a zero, ٠). */
const SEP = AR ? "، " : " · ";
const digits = (n: number) => (AR ? String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d]) : String(n));
/** The last i with values[i] <= x (values ascending). */
const lastAtOrBefore = (values: number[], x: number) => {
  let lo = 0, hi = values.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (values[mid] <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
};
/** A surah's name without «سورة». */
const surahName = (name: string) => name.replace(/^\S+\s/, "").trim();

export function buildIndex(quran: QuranText, data: { pages: number[]; juz: number[]; athman?: number[] }): MushafIndex {
  const ayahs = [...quran.values()];
  const pageOf = (i: number) => lastAtOrBefore(data.pages, i) + 1;
  const name = (i: number) => (AR ? surahName(ayahs[i].surahName) : ayahs[i].surahNameEn);
  const where = (i: number) =>
    `${name(i)} ${digits(ayahNumber(ayahs[i].surah, ayahs[i].ayah))}${SEP}${t("p.", "ص", "p.")} ${digits(pageOf(i))}`;
  // An ayah's first words (after the basmala, which first ayahs carry): what a reciter knows a place by.
  const opening = (i: number) => {
    const w = ayahs[i].words;
    const from = ayahs[i].ayah === 1 && ayahs[i].surah !== 1 && ayahs[i].surah !== 9 && w.length > 4 && w[0].startsWith("بِسْمِ") ? 4 : 0;
    return w.slice(from, from + 3).join(" ");
  };
  const entry = (i: number, number: number, label: string, detail: string): IndexEntry =>
    ({ label, detail, number, surah: ayahs[i].surah, ayah: ayahs[i].ayah, index: i, page: pageOf(i) });

  const surahs: IndexEntry[] = [];
  ayahs.forEach((a, i) => {
    if (a.ayah === 1) surahs.push(entry(i, a.surah, AR ? surahName(a.surahName) : a.surahNameEn, `${t("p.", "ص", "p.")} ${digits(pageOf(i))}`));
  });
  const juz = data.juz.map((i, k) => entry(i, k + 1, opening(i), where(i)));
  const athman = data.athman
    ? data.juz.map((start, k) => {
        const end = data.juz[k + 1] ?? ayahs.length;
        const inJuz = data.athman!.filter((i) => i >= start && i < end);
        return { juz: k + 1, entries: inJuz.map((i, n) => entry(i, n + 1, opening(i), where(i))) };
      })
    : null;
  return { surahs, juz, athman };
}

type Tab = "surahs" | "juz" | "athman";

/** Draws the index page (#index-page): its tabs and the list of the one open; a tap calls `choose`. */
export function renderIndex(root: HTMLElement, idx: MushafIndex, choose: (e: IndexEntry) => void, tab: Tab = "surahs"): void {
  const tabs = [...root.querySelectorAll<HTMLButtonElement>("[data-tab]")];
  const list = root.querySelector<HTMLElement>(".index-list")!;
  const row = (e: IndexEntry, num: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "index-entry";
    b.dataset.indexEntry = "";
    const n = document.createElement("span");
    n.className = "index-num";
    n.textContent = num;
    const label = document.createElement("span");
    label.className = "index-label";
    label.lang = "ar";
    label.textContent = e.label;
    const detail = document.createElement("span");
    detail.className = "index-detail";
    detail.textContent = e.detail;
    b.append(n, label, detail);
    b.addEventListener("click", () => choose(e));
    const li = document.createElement("li");
    li.append(b);
    return li;
  };
  const show = (which: Tab) => {
    for (const b of tabs) b.setAttribute("aria-selected", String(b.dataset.tab === which));
    if (which === "surahs") list.replaceChildren(...idx.surahs.map((e) => row(e, digits(e.number))));
    else if (which === "juz") list.replaceChildren(...idx.juz.map((e) => row(e, digits(e.number))));
    else
      list.replaceChildren(...(idx.athman ?? []).flatMap((g) => {
        const head = document.createElement("li");
        head.className = "index-group";
        head.textContent = `${t("Juz'", "الجزء", "Juz'")} ${digits(g.juz)}`;
        return [head, ...g.entries.map((e) => row(e, digits(e.number)))];
      }));
    list.scrollTop = 0;
  };
  for (const b of tabs) {
    b.hidden = b.dataset.tab === "athman" && !idx.athman;
    b.onclick = () => show(b.dataset.tab as Tab);
  }
  show(tab === "athman" && !idx.athman ? "surahs" : tab);
}
