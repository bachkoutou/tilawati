/**
 * Links to the project's GitHub issue forms (.github/ISSUE_TEMPLATE): nothing is sent from the app. GitHub fills a
 * form's fields from query parameters named by field id; only the build and the system go in the link.
 */
const NEW_ISSUE = "https://github.com/bachkoutou/tilawati/issues/new";

/** "iPhone, iOS 18.7", "iPad", "Android 14", "Mac", "Windows", or "other". */
export function systemName(ua: string, touch: number): string {
  const ios = /(iPhone|iPad|iPod).*? OS (\d+)_(\d+)/.exec(ua);
  if (ios) return `${ios[1]}, iOS ${ios[2]}.${ios[3]}`;
  if (/Macintosh/.test(ua)) return touch > 1 ? "iPad" : "Mac"; // iPadOS asks for desktop pages as a Mac
  const android = /Android (\d+(?:\.\d+)?)/.exec(ua);
  if (android) return `Android ${android[1]}`;
  if (/Windows/.test(ua)) return "Windows";
  if (/Linux/.test(ua)) return "Linux";
  return "other";
}

export function feedbackUrl(kind: "feature" | "bug", build: string, system: string): string {
  const q = new URLSearchParams({ template: `${kind}.yml`, version: build });
  if (kind === "bug") q.set("system", system);
  return `${NEW_ISSUE}?${q}`;
}
