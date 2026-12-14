/**
 * Sets and draws mushaf pages off the main thread, so a riffle doesn't stutter while its pages are drawn. Replies with
 * the page's layout and bitmaps of the printed page (and, when asked, the bare page). Replies `unsupported` where a
 * worker can't draw text (no OffscreenCanvas or no fonts in workers); the main thread draws pages itself then.
 */

import fontUrl from "@fontsource/amiri-quran/files/amiri-quran-arabic-400-normal.woff2?url";
import { FONT, FONT_FILE, fontId, fontLive, fontReady, inkPage, layoutPage, setFont, setPageStyle, type Ayah, type PageStyle, type Printed } from "./page";
import { pageFont, type FontId } from "../../quran-font";

export type PageRequest = { id: number; page: number; ayahs: Ayah[] | null; head: [string, string]; printed: Printed | null; next: string; scale: number; bare: boolean; style?: PageStyle; font?: FontId };

/** The font loaded, once for each font asked for (the main thread names it: the worker has no storage). */
const loading = new Map<FontId, Promise<void>>();
function ready(): Promise<void> {
  const id = fontId();
  let p = loading.get(id);
  if (!p) loading.set(id, (p = (async () => {
    const fonts = (self as unknown as { fonts?: FontFaceSet }).fonts;
    if (typeof OffscreenCanvas === "undefined" || !fonts) throw new Error("unsupported");
    fonts.add(await new FontFace(FONT.replace(/"/g, ""), `url(${FONT_FILE ?? fontUrl})`).load());
    // Loaded isn't always drawable yet (an iPhone): a moment more. Pages drawn before are marked, and drawn again.
    await fontReady(3000);
  })()));
  return p;
}

/** The 1405 print's page fonts, each loaded once (the page's words are written in it). */
const pages = new Map<string, Promise<void>>();
function pageReady(page: number): Promise<void> {
  const { family, url } = pageFont(page);
  let p = pages.get(family);
  if (!p) pages.set(family, (p = new FontFace(family, `url(${url})`).load().then((f) => { (self as unknown as { fonts: FontFaceSet }).fonts.add(f); })));
  return p;
}

self.onmessage = async (e: MessageEvent<PageRequest>) => {
  const { id, page, ayahs, head, printed, next, scale, bare, style, font } = e.data;
  if (font) setFont(font);
  try {
    await ready();
    // A page font that doesn't load: the page is written in the text's font instead (no glyph codes).
    if (ayahs?.[0]?.glyphFont) await pageReady(page).catch(() => { for (const a of ayahs) delete a.glyphs; });
  } catch {
    return postMessage({ id, unsupported: true });
  }
  if (style) setPageStyle(style);
  const lay = layoutPage(page, ayahs, head, printed, next);
  const { base, inked } = inkPage(lay, scale);
  const out = { id, live: fontLive(), lay, inked: (inked as OffscreenCanvas).transferToImageBitmap(), base: bare ? (base as OffscreenCanvas).transferToImageBitmap() : null };
  postMessage(out, { transfer: out.base ? [out.inked, out.base] : [out.inked] });
};
