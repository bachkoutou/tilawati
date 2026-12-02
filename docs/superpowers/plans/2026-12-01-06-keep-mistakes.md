# Keep a session's mistakes

**Goal:** every mistake of a session stays red until the reciter erases them: while reciting (after moving on, and
after a self-correction), in later sittings, and when looking back at the session from the list.

- [ ] 1. `MistakeLog` (pure): what the take keeps. A mistake stays once beeped, even if the reciter corrects it
  (resolved); only the engine taking back an unsure call (uncertain) removes it. `clear()` forgets everything so far,
  and later events for those ids are ignored.
- [ ] 2. `clearMistakes(id)` in sessions.
- [ ] 3. The take records with `MistakeLog` (marks, notes, summary, save); earlier sittings' mistakes are drawn in the
  same red as the take's.
- [ ] 4. «مسح الأخطاء» in the player (two taps): erases the session's mistakes (saved and this take's) and releases a
  held mistake.
- [ ] 5. Sessions list: «مسح الأخطاء» (two taps), and each mistake word opens the session in reading mode on its page,
  every mistake in red; ▶ then continues that session.
- [ ] 6. `/code-review` and fixes.
- [ ] 7. Check on the iPhone.
