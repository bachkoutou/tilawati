# Stop at a mistake (setting)

**Goal:** a setting for what happens after a mistake: keep following (as before), or hold on the mistake's word until the reciter goes back and recites it again.

- [x] 1. `MistakeStop` (`src/mistake-stop.ts`): holds on the earliest open mistake; past it nothing is followed; going back to the word (after going past) or the checker taking the mistake back lets go. Tests in `test/mistake-stop.test.ts`.
- [x] 2. Setting `onMistake: "continue" | "stop"` (default stop, since 2026-12-01), «عند الخطأ» card on the settings page.
- [x] 3. Recitation view: while held, the page waits, a red hint names the word to go back to, and mistakes reported past it aren't kept.
- [x] 4. `/code-review` and fixes.
- [ ] 5. Check on the iPhone.
