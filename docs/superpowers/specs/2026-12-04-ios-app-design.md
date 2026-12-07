# Tilawati as an iPhone app (and later Android), with the web app kept as it is

Date: 2026-12-04. Status: draft. Branch `feature/ios-app` (from `main`).

## What the user asked

- A true mobile app: installing to the Home Screen is not clear for people. Apple first (the user has an Apple
  account); Android later, with testers.
- The web app keeps working as now, for those who don't want to install anything: both, from one code.
- Make "how to install it" clearer in the web app too.

## How

**Capacitor** (MIT, project-local packages `@capacitor/core`, `@capacitor/cli`, `@capacitor/ios`): it puts the built
web app (`dist/`, the same `vite build` as the public Worker) inside a native iOS app, in a WKWebView served from
`capacitor://localhost`. One codebase, three outputs: the web app (unchanged), the iPhone app, later Android
(`@capacitor/android`, the same project).

- **Everything is inside the app:** the page, the code, the three mushafs' files (Hafs, Warsh, Qalun). They open
  offline from the first launch. Tilawa's model (~25 MB and up) is still downloaded at the first recitation from
  tilawa.dev (it allows any origin) and kept in the "tilawa-models" cache, as on the web.
- **The microphone:** iOS asks once (Info.plist `NSMicrophoneUsageDescription`); Capacitor then grants the page's
  `getUserMedia`. Audio never leaves the phone, as on the web.
- **In the app, the web-only parts are off** (`src/native.ts`, `NATIVE`):
  - the service worker (WKWebView does not run one on `capacitor://`; the files are inside the app anyway);
  - the "Add to Home Screen" sheet.
- **Identity:** bundle id `io.github.bachkoutou.tilawati` (follows the project's GitHub address; it cannot change
  once on the App Store), name «تلاوتي», portrait, the emerald and gold icon (1024 px: enlarged from the 512 px for
  test builds, to be redrawn sharp before the App Store).
- **Privacy:** no analytics, no account, no server of ours. The App Store's privacy label: "Data Not Collected".

## Steps

1. Build the app; run it in the iOS Simulator (Claude checks: it opens, the mushaf shows, the model loads).
2. The user installs it on their iPhone with a cable, through Xcode, with their own Apple account (free: the app
   stops opening after 7 days until it is installed again). The question it answers: do the microphone and the
   recognition work inside the app as in Safari?
3. The Apple Developer Program ($99 a year, paid and enrolled by the user; an individual account shows the user's
   legal name as the seller). Then TestFlight for the user and the reciters.
4. The App Store: screenshots, description (Arabic, English, French), privacy label, Apple's review. Each submission
   is a publication: it needs the user's yes.

## The install guide (web app)

Today a sheet shows 1.5 s after the first open, which is when the welcome opens now; dismissed, it hides for a week.
Instead:

- it shows after the welcome has closed, never under it;
- "Install the app" stays reachable at any time from the app's menu (More), not only from the sheet;
- once the App Store app exists, iPhone users are offered it there too.

## What stays the same

The web app and its deploys; the public Worker `tilawati` builds as before. Nothing of the native project is in the web
build.
