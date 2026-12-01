# Phase 1 — iPhone spike

**Goal:** answer risks R1–R4 of the design spec on the user's iPhone before building the real UI.
**Spec:** `docs/superpowers/specs/2026-12-01-tilawati-design.md` §4, §5, §7.
**Branch / worktree:** `feature/iphone-spike` in `.worktrees/iphone-spike`.

The spike page is throwaway UI, but `beep.ts`, `wakelock.ts` and `pocket.ts` are kept for the MVP and
are built test-first.

## Tasks

- [x] **1. Scaffold.** Vite + TypeScript (strict), pnpm, Vitest (jsdom). Dependencies: `@tilawa/core`
  2.0.1, `onnxruntime-web` pinned to the version in `https://tilawa.dev/v2/manifest.json` (1.30.0), so the
  WASM files the SDK fetches match. Dev: `wrangler` (local to the repo). Scripts: `dev`, `build`, `test`,
  `typecheck`. A smoke test that runs.
- [x] **2. `src/feedback/beep.ts`.** `beep(ctx, { volume })` schedules a ~150 ms tone with a short
  attack/release envelope on an existing `AudioContext`; it resumes a suspended context first and never
  throws. Tests with a fake context: oscillator + gain created, envelope scheduled, stop time, volume 0
  plays nothing.
- [x] **3. `src/wakelock.ts`.** `keepAwake()` returns `{ release() }`; requests `navigator.wakeLock`,
  re-requests on `visibilitychange` → visible while held, reports `unsupported` without throwing. Tests
  with a fake `navigator.wakeLock` and document visibility.
- [x] **4. `src/pocket.ts`.** `enterPocket(root, { onExit })` adds a full-screen `#000` layer that hides
  everything, and exits on double-tap (two taps within 350 ms) or a 1 s long-press; single taps do
  nothing. Tests with jsdom pointer events.
- [x] **5. Spike page (`index.html`, `src/spike.ts`).**
  - Start button: `prepareMicrophone()` synchronously in the tap, keep `prepared.context` for the
    beep, then `createTilawa()` (tier auto), `startFreeRecitation()` or `startMemorization()` from a
    surah/ayah form, `listen(session, { prepared, onLevel })`.
  - On a `checker` event with state `confirmed`: beep and append to the mistakes list.
  - "Test beep" button; beep volume slider.
  - Pocket button: `keepAwake()` + `enterPocket()`.
  - **Liveness log** (for R1): count `onLevel` callbacks per 10 s bucket and record
    `visibilitychange`, wake-lock and session state events with timestamps to `localStorage`. After
    a session the page shows the buckets, so a gap means the microphone stopped.
  - **Latency** (for R4): log the time between each `suspected` and `confirmed` event.
  - Shows model tier, backend and load time.
- [x] **6. Deploy preview.** With the user's yes: `wrangler deploy` (static assets, wrangler.jsonc; Pages now redirects to Workers)
  → https://tilawati.anisberejebzaytouna.workers.dev.
- [ ] **7. Device test (user, on the iPhone), in Safari and as a home-screen app:**
  - R1: 30 minutes in pocket mode, then check the liveness log for gaps.
  - R2: deliberately make 5 mistakes. Did each beep sound at normal volume through the speaker? Did
    any beep cause an extra mistake or lose the place?
  - R3: battery % before and after, and whether the phone got warm.
  - R4: does the beep come soon enough? Try `confirm: { after: "next-word" }` against the default
    2.5 s delay.
- [ ] **8. Record results** in `docs/operations/2026-12-xx-iphone-spike-results.md` and adjust the spec.
  `/code-review`, then merge.
