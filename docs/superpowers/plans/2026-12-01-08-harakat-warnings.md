# Harakat and madd warnings (experimental)

**Goal:** an orange, non-blocking warning on a word whose harakah inside the word, or whose madd, was said wrong.

**Evidence (iPhone, lite model, the reciter's own voice; fixtures in test/fixtures/recitations.json):** the early
layer (`inter1`) hears the vowel said. Correct al-Fatiha: 0 warnings. Al-Fatiha with 10 deliberate mistakes:
الحِمد، الرَّحِم، نعبَد، نُستعين found, plus الرحمٰن and مالك (madd said short?). An-Nur 61: تُعقلون found. Not
caught yet: an added madd, a dropped shadda (they need durations).

- [x] 1. `harakat.ts` (pure): early-layer decoding, local alignment with the expected sounds around the reciter's
  place, judging (haraka: another short vowel; madd: a long vowel said short; a word's last short vowel never judged).
  Tested on the three real recitations.
- [x] 2. `phonemes.txt` built from Tilawa's reference at build time (vite plugin).
- [x] 3. Setting «تنبيهات التشكيل والمد (تجريبي)», off by default; the engine records evidence when it's on, and the
  take lets each chunk go once read (unless diagnostics keep them). Orange on the mushaf and the ayah; erase clears it.
- [x] 4. `/code-review` and fixes.
- [ ] 5. On the iPhone: false warnings on a correct recitation? Deliberate mistakes found?
- [ ] 6. Later: keep warnings with the session; added madd and shadda from durations.
