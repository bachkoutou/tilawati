# Diagnostics: can the model hear harakat and madd?

**Goal:** find out, on the reciter's own voice, whether pronunciation mistakes (harakat, madd, shadda) can be
detected, before building orange non-blocking warnings for them.

**Finding so far (synthetic Arabic voice, lite model):** the engine only reports memorization mistakes, and the
model's last layer rewrites vowels toward the Quran text it expects. Its early layer (`inter1`) hears the vowel that
was actually said: نعبَد, المستقَيم, العالِمين (deliberate mid-word errors) all come out with the said vowel there, and
the correct readings with the right one. Word-final vowels (case endings) are noisier.

- [x] 1. `diagnostics.ts`: a plain-text report per take (checker events, locked places, the last layer's tokens with
  their lengths, and the early layer's own reading), kept on the device (8 takes, 1.5 MB at most).
- [x] 2. Setting «التشخيص (تجريبي)»: record on/off (reloads the engine with `recordEvidence`), copy the report (or a
  text box to copy by hand), clear.
- [ ] 3. `/code-review` and fixes.
- [ ] 4. On the iPhone: recite with deliberate harakat and madd mistakes, copy the report, and compare offline with
  ref-v3.
- [ ] 5. If the early layer holds up on a real voice: orange, non-blocking warnings (experimental setting).
