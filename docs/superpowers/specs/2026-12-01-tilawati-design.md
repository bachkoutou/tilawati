# Tilawati — Design Specification

**Date:** 2026-12-01
**Status:** Draft, awaiting the user's review
**Audience:** One user, reciting from memory on an iPhone

## 1. Product intent

A web app (PWA) that listens while the user recites the Quran from memory and tells them, immediately,
when they make a mistake. It is the tilawa.dev experience, reduced to listening and correcting, with two
additions the demo lacks:

1. **Pocket mode**: listening continues with the screen fully black, so the phone can sit face-up or in
   a pocket without the user watching it.
2. **A beep on each mistake**, so the user hears the correction without looking at the screen.

Lightness and responsiveness come before features.

## 2. Foundation: Tilawa

- **Engine:** `@tilawa/core` 2.x (MIT code, CC BY 4.0 weights), browser entry `@tilawa/core/web`, with
  `onnxruntime-web`. Everything runs on the device; no audio leaves the phone.
- **Model:** the Lite tier (`tilawa-v2-lite-c16-l128-int8@1`, ~25 MB). The SDK picks it on iPhone.
  It downloads once and is cached by the SDK's `cacheStorage`.
- **Model hosting:** the SDK's default (`tilawa.dev/v2/`, sha256-checked) for now. Self-hosting the
  model and runtime on our own static host (docs/self-hosting.md upstream) is a later option if
  tilawa.dev availability becomes a concern.
- **UI source:** `web/frontend` of `github.com/yazinsai/tilawa` (MIT). We fork, with credit:
  - the WebGL mushaf (`src/mushaf.ts`, `src/mushaf/{gl,page,pages.worker}.ts`, `mushaf.css`),
  - its data (`public/mushaf.json`, `public/quran-text.txt`) and Arabic fonts (OFL),
  - the recitation view logic from `src/main.ts` (`RecitationView`: position → highlight words,
    checker → mark mistakes, self-correction → unmark),
  - `src/lib/mic.ts` (`prepareMic`, which must run inside the Start tap for iOS Safari),
  - tokens and styles needed by the above.

  We drop the server, blog, help/recording collection, landing-page field animation, example
  playback and the English/Arabic marketing copy.
- **Attribution:** an "About" line crediting Tilawa (tilawa.dev), as the weight license requires,
  plus the upstream LICENSE and font OFL files.

## 3. Scope

### 3.1 MVP

1. **Recite:** one Start button. Two modes, as in Tilawa:
   - *Free recitation*: Tilawa finds the place on its own.
   - *Passage*: surah plus an ayah range (`startMemorization`).
     Removed from the interface on 2026-12-02 at the user's request: «جلسة جديدة» starts free recitation at
     once, with no step before it. `start(passage)` stays for sessions saved from a passage.
2. **Mushaf view:** the Tilawa mushaf follows the user word by word and marks confirmed mistakes. The
   current ayah is shown large, as in the demo.
3. **Live mistakes, no separate correction step** (decided 2026-12-01 after two iPhone tests):
   - A word turns red (red ink, red background on the mushaf) as soon as Tilawa *suspects* a mistake,
     with one beep. Waiting for `confirmed` is too late: omissions are only confirmed two ayahs later or
     when the session ends.
   - A self-correction (`resolved`) or an unclear call (`uncertain`) takes the red back off, and the
     recitation simply continues. No retry gate (tried and dropped: it broke the flow).
   - Confirmed mistakes are listed under the mushaf; the summary after Stop is secondary.
   - Beep: a square wave at full volume by default (a sine was too quiet on the iPhone while the
     microphone is open); on/off and volume in settings.
4. **Pocket mode:** see §4.
5. **Session summary:** when the user stops, a list of the confirmed mistakes (ayah, word, type).
6. **Installable and offline:** add to home screen. After the first run, the app shell, mushaf data
   and model work without a network.
7. **Arabic-first, RTL** interface.
8. **Focus mode** (decided 2026-12-01 on the iPhone): while reciting, the whole mushaf page fills the
   screen; the header shrinks to one thin line (surah and ayah); a small player of round buttons sits
   under the page (start over, stop, pocket mode). On the last word of a page, the mushaf waits 1.5 s
   and turns to the next page, so the next ayahs are there to prompt the reciter.
9. **Sessions** (decided 2026-12-01): see §3.3.

### 3.3 Sessions

- A *session* is one ongoing piece of recitation, possibly over several sittings (e.g. a juz over a
  week). Stored on the device only (localStorage), never sent anywhere.
- Each session keeps: a name (optional), when it was created and last used, total time, the ayahs
  recited, where the reciter stopped (surah, ayah, word), and the confirmed mistakes (word, type, when).
- **New session:** the Start button starts a new session. A session is saved only once something has
  been recited, so false starts leave nothing behind.
- **Resume:** continues the *same* session. The mushaf opens on the page where the reciter stopped;
  earlier mistakes show in a softer red, new ones in full red with the beep. New ayahs and mistakes are
  added to that session.
- The session is saved on Stop, every 20 s while reciting, and when the app goes to the background, so
  an iOS kill loses at most a few seconds.
- **Start over (⟲)** saves the sitting so far and starts a fresh sitting in the same session.
- **Sessions page:** the list of sessions, most recent first: name (or date), date, the ayah ranges
  covered, time spent, number of mistakes. Each can be resumed, opened to see its mistaken words,
  renamed, or deleted (a second tap confirms).

### 3.2 Not in the MVP

- Real lock-screen listening. iOS Safari suspends the microphone when the screen locks; this needs a
  native app, which the user has ruled out for now (no Apple Developer fee).
- Tajweed or pronunciation grading (Tilawa does not do it).
- Accounts, sync, statistics, streaks. (Session history on the device is in, §3.3.)
- Audio recording or playback of the user's recitation.
- Any server or backend. The app is static files.

## 4. Pocket mode

- Entered with a button while listening, or automatically after N seconds of locked tracking
  (setting, default off).
- Holds a **Screen Wake Lock** (`navigator.wakeLock`, iOS Safari 16.4+, home-screen apps 18.4+) so iOS
  does not auto-lock and stop the microphone.
- Shows a full-screen **pure black** layer (`#000`). On the iPhone's OLED screen, black pixels are
  off, so battery use is close to a locked screen. Optionally a very dim current-ayah reference
  (setting).
- Exit: a double-tap or long-press anywhere, to avoid accidental exits from a pocket.
- The wake lock is re-acquired whenever the page becomes visible again, because iOS releases it.
- **If the user locks the phone anyway** (side button) or switches apps: the microphone stops. On
  return the app shows "Listening paused", plays nothing, and offers to resume. In passage mode it
  resumes from the last confirmed ayah.

## 5. Beep

- Generated with Web Audio (an oscillator with a short envelope, ~150 ms). No audio file to load.
- Played on the **same `AudioContext`** the microphone uses. iOS only lets audio run if it was started
  or resumed inside the Start tap, and that context already was.
- Tilawa's microphone has echo cancellation off, so the microphone will hear the beep. The tone's
  pitch and length are chosen so the engine does not take it for speech. This is verified on the
  device (risk R2).
- No vibration: iOS Safari does not support the Vibration API.

## 6. Architecture

- **Stack:** Vite + plain TypeScript, like Tilawa's `web/frontend`. No UI framework: the forked mushaf
  code is framework-free, and this keeps the bundle small. Vitest for unit tests, Playwright for one
  end-to-end flow driven by a WAV file instead of the microphone.
- **Layout:** a single package (no monorepo):
  - `src/mushaf/`: forked from Tilawa, kept close to upstream so fixes can be merged in.
  - `src/session.ts`: creates Tilawa, starts and stops sessions, turns engine events into app events.
  - `src/feedback/beep.ts`, `src/pocket.ts`, `src/wakelock.ts`.
  - `src/ui/`: Start screen, recitation view, summary, settings.
  - `public/`: fonts, mushaf data, manifest, service worker.
- **Service worker:** precaches the app shell and mushaf data. Tilawa's own `cacheStorage` caches the
  model.
- **Settings:** in `localStorage` (beep on/off, volume, auto pocket mode, dim reference).
- **Hosting:** static files on Cloudflare Pages (free; HTTPS is required for the microphone). Production
  deploys only with the user's yes.

## 7. Risks to verify on the iPhone first

- **R1:** the microphone keeps running for 30+ minutes under a wake lock with a black screen, in
  Safari and as a home-screen app.
- **R2:** the beep does not cause false mistakes or lose the place. Playing sound while recording
  might also move iOS output to the earpiece or lower the volume; check what the user actually hears.
- **R3:** battery and heat over a 30-minute session with the Lite model.
- **R4:** time from a mistake to the beep is short enough to be useful (`confirm` policy tuning).

Phase 1 is a spike that answers R1 to R4 before the UI is built.

## 8. Phases

0. **Setup:** repo, CLAUDE.md, this spec, plan.
1. **iPhone spike:** a minimal page with Start, the Tilawa session, beep and black layer. Deployed to a
   preview URL and tested by the user (R1 to R4).
2. **MVP:** fork the mushaf, recitation view, passage picker, settings, summary, PWA/offline.
3. **Later, as the user decides:** history, weak-ayah review, self-hosted model, native app.
