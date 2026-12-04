/**
 * Inside the iPhone app (Capacitor: docs/superpowers/specs/2026-12-04-ios-app-design.md), the same page runs from
 * `capacitor://localhost`, with Capacitor's bridge (`window.Capacitor`) set before the page's scripts. There, the
 * web-only parts are off: the service worker (the files are inside the app) and the "Add to Home Screen" sheet.
 */
function native(): boolean {
  try {
    const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.()) return true;
    return typeof location !== "undefined" && location.protocol === "capacitor:";
  } catch {
    return false;
  }
}

export const NATIVE: boolean = native();
