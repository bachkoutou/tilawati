/**
 * "Add to Home Screen". iOS has no install prompt: the sheet shows the steps (Share, then Add to Home Screen),
 * which only Safari offers. Android gets the browser's own prompt when it has one.
 */

export type InstallPlatform = "ios-safari" | "ios-other" | "android" | "desktop";

/** Dismissed: asked again after a week. */
export const SNOOZE_MS = 7 * 24 * 3600 * 1000;
const KEY = "tilawati-install-dismissed";

export function installPlatform(ua: string, maxTouchPoints: number): InstallPlatform {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua) ? "ios-other" : "ios-safari";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

export function shouldOfferInstall(o: { standalone: boolean; dismissedAt: number | null; now: number; platform: InstallPlatform }): boolean {
  if (o.standalone || o.platform === "desktop") return false;
  return o.dismissedAt === null || o.now - o.dismissedAt > SNOOZE_MS;
}

export function isStandalone(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;
}

export function dismissedAt(): number | null {
  try {
    const v = Number(localStorage.getItem(KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null; // storage blocked
  }
}

export function dismiss(now: number): void {
  try {
    localStorage.setItem(KEY, String(now));
  } catch {
    /* private mode: it shows again next time */
  }
}

/** Chrome's deferred install prompt (Android). */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

const SHARE_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" /><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" /></svg>`;
const ADD_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" /></svg>`;

/** Shows the sheet once the page has settled, if it should. */
export function offerInstall(): void {
  const platform = installPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  let deferred: InstallPromptEvent | null = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
  });
  if (!shouldOfferInstall({ standalone: isStandalone(), dismissedAt: dismissedAt(), now: Date.now(), platform })) return;

  setTimeout(() => {
    const view = document.body.dataset.view;
    if (view !== "idle" && view !== "ready") return; // never over a recitation
    const steps =
      platform === "ios-safari"
        ? `<ol class="install-steps">
             <li><span class="install-icon">${SHARE_ICON}</span> اضغط زر <b>المشاركة</b> (أو ⋯ ثم مشاركة)</li>
             <li><span class="install-icon">${ADD_ICON}</span> اختر <b>«إضافة إلى الشاشة الرئيسية»</b></li>
             <li><span class="install-icon install-app">ت</span> افتح تلاوتي من أيقونتها</li>
           </ol>`
        : platform === "ios-other"
          ? `<p class="install-text">على الآيفون تتم الإضافة من <b>Safari</b>: افتح هذه الصفحة فيه، ثم اضغط زر المشاركة واختر «إضافة إلى الشاشة الرئيسية».</p>`
          : `<p class="install-text">من قائمة المتصفح ⋮ اختر <b>«تثبيت التطبيق»</b> أو «إضافة إلى الشاشة الرئيسية».</p>`;
    const sheet = document.createElement("div");
    sheet.className = "install-backdrop";
    sheet.innerHTML = `
      <section class="install-sheet" role="dialog" aria-modal="true" aria-labelledby="install-title">
        <img class="install-logo" src="/icon-192.png" alt="" width="64" height="64" />
        <h2 id="install-title">أضف تلاوتي إلى شاشتك الرئيسية</h2>
        <p class="install-why">تفتح بملء الشاشة كتطبيق، أسرع، ومستعدّة للتنبيهات القادمة.</p>
        ${steps}
        <div class="install-actions">
          <button type="button" class="primary-btn" data-install="go" hidden>ثبّت التطبيق</button>
          <button type="button" class="secondary-btn" data-install="later">لاحقًا</button>
        </div>
        ${platform === "ios-safari" ? `<div class="install-arrow" aria-hidden="true"></div>` : ""}
      </section>`;
    const close = () => {
      dismiss(Date.now());
      sheet.classList.add("leaving");
      setTimeout(() => sheet.remove(), 250);
    };
    const go = sheet.querySelector<HTMLButtonElement>('[data-install="go"]')!;
    if (deferred) {
      go.hidden = false;
      go.addEventListener("click", () => { void deferred?.prompt().finally(close); });
    }
    sheet.querySelector('[data-install="later"]')!.addEventListener("click", close);
    sheet.addEventListener("click", (e) => { if (e.target === sheet) close(); });
    document.body.append(sheet);
  }, 1500);
}
