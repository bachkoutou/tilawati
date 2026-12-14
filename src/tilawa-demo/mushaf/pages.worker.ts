/**
 * Sets and draws mushaf pages off the main thread, so a riffle doesn't stutter while its pages are drawn. Replies with
 * the page's layout and bitmaps of the printed page (and, when asked, the bare page). Replies `unsupported` where a
 * worker can't draw text (no OffscreenCanvas or no fonts in workers); the main thread draws pages itself then.
 */

import fontUrl from "@fontsource/amiri-quran/files/amiri-quran-arabic-400-normal.woff2?url";
import { FONT, FONT_FILE, fontLive, fontReady, HEAD_FONT, HEAD_FONT_FILE, inkPage, layoutPage, setPageStyle, type Ayah, type PageStyle, type Printed } from "./page";

export type PageRequest = { id: number; page: number; ayahs: Ayah[] | null; head: [string, string]; printed: Printed | null; next: string; scale: number; bare: boolean; style?: PageStyle };

const ready = (async () => {
  const fonts = (self as unknown as { fonts?: FontFaceSet }).fonts;
  if (typeof OffscreenCanvas === "undefined" || !fonts) throw new Error("unsupported");
  fonts.add(await new FontFace(FONT.replace(/"/g, ""), `url(${FONT_FILE ?? fontUrl})`).load());
  if (HEAD_FONT_FILE) fonts.add(await new FontFace(HEAD_FONT.replace(/"/g, ""), `url(${HEAD_FONT_FILE})`).load());
  // Loaded isn't always drawable yet (an iPhone): a moment more. Pages drawn before are marked, and drawn again.
  await fontReady(3000);
})();

self.onmessage = async (e: MessageEvent<PageRequest>) => {
  const { id, page, ayahs, head, printed, next, scale, bare, style } = e.data;
  try {
    await ready;
  } catch {
    return postMessage({ id, unsupported: true });
  }
  if (style) setPageStyle(style);
  const lay = layoutPage(page, ayahs, head, printed, next);
  const { base, inked } = inkPage(lay, scale);
  const out = { id, live: fontLive(), lay, inked: (inked as OffscreenCanvas).transferToImageBitmap(), base: bare ? (base as OffscreenCanvas).transferToImageBitmap() : null };
  postMessage(out, { transfer: out.base ? [out.inked, out.base] : [out.inked] });
};
