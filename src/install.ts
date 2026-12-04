import { NATIVE } from "./native";
import { t } from "./tilawa-demo/i18n";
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

export function shouldOfferInstall(o: { standalone: boolean; dismissedAt: number | null; now: number; platform: InstallPlatform; native?: boolean }): boolean {
  if (o.native || o.standalone || o.platform === "desktop") return false; // the iPhone app is installed already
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

let deferred: InstallPromptEvent | null = null;
let listening = false;
/** Chrome (Android) offers its own prompt once: kept for the sheet's «Install the app» button. */
function listen(): void {
  if (listening) return;
  listening = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
  });
}

const platformNow = () => installPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0);

/** Something to install here: a phone's browser, not the app already (Home Screen or the iPhone app). */
export function canInstall(): boolean {
  return !NATIVE && !isStandalone() && platformNow() !== "desktop";
}

/** On its own, once the page has settled: after the welcome has closed (never under it), and never over a recitation. */
export function offerInstall(): void {
  listen();
  if (!shouldOfferInstall({ standalone: isStandalone(), dismissedAt: dismissedAt(), now: Date.now(), platform: platformNow(), native: NATIVE })) return;
  const later = () =>
    setTimeout(() => {
      const view = document.body.dataset.view;
      if (view !== "idle" && view !== "ready") return;
      if (!document.querySelector(".install-backdrop")) showInstallSheet();
    }, 1500);
  const welcome = document.getElementById("welcome") as HTMLDialogElement | null;
  if (welcome?.open) welcome.addEventListener("close", later, { once: true });
  else later();
}

/** The sheet, now: from the More menu («ثبّت التطبيق») at any time, or from offerInstall. */
export function showInstallSheet(): void {
  listen();
  const platform = platformNow();
  const steps =
    platform === "ios-safari"
      ? `<ol class="install-steps">
           <li><span class="install-icon">${SHARE_ICON}</span> ${t("Tap the <b>Share</b> button (or ⋯ then Share)", "اضغط زر <b>المشاركة</b> (أو ⋯ ثم مشاركة)", "Touchez le bouton <b>Partager</b> (ou ⋯ puis Partager)")}</li>
           <li><span class="install-icon">${ADD_ICON}</span> ${t("Choose <b>“Add to Home Screen”</b>", "اختر <b>«إضافة إلى الشاشة الرئيسية»</b>", "Choisissez <b>« Sur l'écran d'accueil »</b>")}</li>
           <li><span class="install-icon install-app">ت</span> ${t("Open تلاوتي Tilawati from its icon", "افتح تلاوتي من أيقونتها", "Ouvrez تلاوتي Tilawati depuis son icône")}</li>
         </ol>`
      : platform === "ios-other"
        ? `<p class="install-text">${t("On iPhone it's added from <b>Safari</b>: open this page there, then tap Share and choose “Add to Home Screen”.", "على الآيفون تتم الإضافة من <b>Safari</b>: افتح هذه الصفحة فيه، ثم اضغط زر المشاركة واختر «إضافة إلى الشاشة الرئيسية».", "Sur iPhone, l'ajout se fait depuis <b>Safari</b> : ouvrez-y cette page, puis touchez Partager et choisissez « Sur l'écran d'accueil ».")}</p>`
        : `<p class="install-text">${t("From the browser's ⋮ menu, choose <b>“Install app”</b> or “Add to Home screen”.", "من قائمة المتصفح ⋮ اختر <b>«تثبيت التطبيق»</b> أو «إضافة إلى الشاشة الرئيسية».", "Dans le menu ⋮ du navigateur, choisissez <b>« Installer l'application »</b> ou « Ajouter à l'écran d'accueil ».")}</p>`;
  const sheet = document.createElement("div");
  sheet.className = "install-backdrop";
  sheet.innerHTML = `
    <section class="install-sheet" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <img class="install-logo" src="/icon-192.png" alt="" width="64" height="64" />
      <h2 id="install-title">${t("Add تلاوتي Tilawati to your Home Screen", "أضف تلاوتي إلى شاشتك الرئيسية", "Ajoutez تلاوتي Tilawati à votre écran d'accueil")}</h2>
      <p class="install-why">${t("Its icon on your Home Screen: it opens full screen like an app, works without internet, and is one tap away.", "أيقونتها على شاشتك الرئيسية: تفتح بملء الشاشة كتطبيق، وتعمل دون إنترنت، وتبقى على بُعد لمسة.", "Son icône sur votre écran d'accueil : elle s'ouvre en plein écran comme une application, fonctionne sans internet, à portée d'un geste.")}</p>
      ${steps}
      <div class="install-actions">
        <button type="button" class="primary-btn" data-install="go" hidden>${t("Install the app", "ثبّت التطبيق", "Installer l'application")}</button>
        <button type="button" class="secondary-btn" data-install="later">${t("Later", "لاحقًا", "Plus tard")}</button>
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
}
