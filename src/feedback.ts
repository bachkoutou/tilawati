/**
 * Links to the project's GitHub issue forms (.github/ISSUE_TEMPLATE): nothing is sent from the app. GitHub fills a
 * form's fields from query parameters named by field id; only the build and the system go in the link.
 */
const NEW_ISSUE = "https://github.com/bachkoutou/tilawati/issues/new";

/**
 * "iPhone, iOS 27.2", "iPad", "Android 14", "Mac", "Windows", "ChromeOS", "Linux", or "other". Browsers freeze the
 * system's version in the user agent: Safari 26+ always says "iPhone OS 18_6/18_7" (its own Version/ is the iOS
 * one since 26), and Chrome on Android always says "Android 10; K" (then only "Android").
 */
export function systemName(ua: string, touch: number): string {
  const ios = /(iPhone|iPad|iPod).*? OS (\d+)_(\d+)/.exec(ua);
  if (ios) {
    const safari = /Version\/(\d+)\.(\d+)/.exec(ua);
    const [major, minor] = safari && Number(safari[1]) >= 26 ? [safari[1], safari[2]] : [ios[2], ios[3]];
    return `${ios[1]}, iOS ${major}.${minor}`;
  }
  if (/Macintosh/.test(ua)) return touch > 1 ? "iPad" : "Mac"; // iPadOS asks for desktop pages as a Mac
  if (/Android 10; K\b/.test(ua)) return "Android";
  const android = /Android (\d+(?:\.\d+)?)/.exec(ua);
  if (android) return `Android ${android[1]}`;
  if (/CrOS/.test(ua)) return "ChromeOS";
  if (/Windows/.test(ua)) return "Windows";
  if (/Linux/.test(ua)) return "Linux";
  return "other";
}

export function feedbackUrl(kind: "feature" | "bug", build: string, system: string): string {
  const q = new URLSearchParams({ template: `${kind}.yml`, version: build });
  if (kind === "bug") q.set("system", system);
  return `${NEW_ISSUE}?${q}`;
}
