# Tilawati with two mushafs: Hafs and Warsh (experimental), a welcome, a disclaimer

**Update (2026-12-04, the user's request): Qalun is the third mushaf** (Abu Nashit, from al-Shatibiyya; experimental like
Warsh, under `/qalun/`, `qalun/README.md`). What is said below of Warsh's files, font and numbering holds for it.

**Update (2026-12-04, the user's decisions):** «تجريبي» shows on every mushaf (the app is in beta), as a label in the
layout, never over the mushaf: under the name in the header, and in the bar above the page while reciting. The welcome
opens on the sheikh: 1. «لتتعلّم القرآن، اقرأ على شيخ متقن، مشافهةً وجهًا لوجه.» with «إذا كنت متقنًا للقراءة وهدفك الحفظ
والمراجعة، فتلاوتي مناسب لك.»; 2 and 3 as below; 4. «اختر مصحفك.» The logo, the name and the languages sit above the
slides.

Date: 2026-12-04. Status: draft, for the user's yes. Branch `feature/two-mushafs` (from `experimental/warsh`).

## What the user asked

The public Tilawati becomes the app for both riwayat:

1. **Choose the mushaf:** Hafs (as today) or Warsh (al-Azraq, from al-Shatibiyya), with the features the Warsh build
   already has.
2. **A welcome of a few slides** on first open: what the app does (listens, catches wrong or missing words, a jump
   to another place) and what it does not (it is no judge of tajweed). To learn, read to a sheikh, face to face.
3. **The same disclaimer, one line,** in About, on the project page and in the README.
4. **An "experimental" band** in a corner, **only while the Warsh mushaf is chosen.**

The user's decisions (2026-12-04): Warsh goes public now, marked experimental (its rules are drafts until the
reciters confirm them; corrections come in later updates). `tilawati-v2` (behind Access) stays as the test bench.

## How it works

### The riwayah becomes a choice, not a build

Today `VITE_RIWAYAH=warsh` builds a separate app. Instead:

- `src/riwayah.ts` reads the choice once, at page load, from `localStorage` (`tilawati-riwayah`: `hafs` or `warsh`;
  default `hafs`, or the build's `VITE_RIWAYAH` for the test bench). `WARSH` stays a constant for the page's life, so
  the code that already reads it (text, pages, font, al-Fatiha's numbering, harakat off, examples) keeps working.
- **Changing the mushaf saves the choice and reloads the page.** No engine swap while running: simpler, nothing
  half-switched.
- The choice is in Settings ("المصحف: حفص / ورش — تجريبي") and on the welcome's last slide.

### Files

- Hafs's files stay where they are (`/quran.json`, `/mushaf.json`, …). Warsh's are served under `/warsh/`
  (`/warsh/quran.json`, `/warsh/mushaf.json`, `/warsh/field.json`, `/warsh/reference-warsh.json`,
  `/warsh/phonemes.txt`, the Scheherazade font). One helper gives the right path for the chosen riwayah.
- The pages worker has no `localStorage`: it is told the riwayah when it starts (in its URL).
- **Offline:** Hafs is cached at install as today. Warsh's files (~12 MB) are cached the first time Warsh is opened,
  so Hafs users don't download them.

### Sessions

Each new session records its riwayah. The sessions list shows the chosen riwayah's sessions; the ones saved before
this change are Hafs. A Warsh session never resumes on Hafs's numbering, or the reverse.

### The welcome

- The logo above the slides (the first thing a new user sees). Shown once on first open, before anything else; "تخطٍّ" (skip) on every slide; again from About
  ("ما الغاية من التطبيق؟"). Plain HTML and CSS, swiped or tapped, no library (lightness rule).
- In the interface's language (Arabic, English, French). Proposed Arabic text, **for the user to correct:**
  1. **تلاوتي للحافظ المتقن.** اقرأ من حفظك، ويتابعك كلمةً كلمة على المصحف، لتراجع حفظك وتثبّته.
  2. **ينبّهك على الخطأ في الكلمات:** كلمة سقطت أو تبدّلت، أو انتقال إلى موضع آخر. صوتك لا يغادر هاتفك.
  3. **عونٌ على الحفظ، لا على التجويد.** لا يحكم على التجويد ولا على دقائق الأداء؛ يعينك على مراجعة حفظك.
  4. **لتتعلّم القرآن، اقرأ على شيخ متقن، مشافهةً وجهًا لوجه.** ثم اختر مصحفك: حفص، أو ورش (تجريبي).

### The disclaimer line

«تلاوتي عونٌ على المراجعة، لا يُغني عن القراءة على شيخ متقن مشافهةً.» In About (under the description), on the
project page (`site/index.html`) and in the README, in each page's languages.

### The experimental band

A small tab on the screen's end edge, partway down (left in Arabic, right in English and French): «تجريبي». A corner
band, tried first, covered the header's name on a phone. Shown only
with the Warsh mushaf, on every screen. Tapping it says: «رواية ورش تجريبية: أحكامها مسودّة حتى يراجعها القرّاء.»

## What stays the same

- Hafs works exactly as today, and is the default.
- Audio never leaves the device; no new dependency; no backend.
- The harakat warnings stay off on Warsh.
- Tilawati still checks words, not the riwayah's forms (see the naql test in Riwayat's plan).

## Releasing

1. Build on this branch; tests first for each behavior change.
2. Deploy to `tilawati-v2` (behind Access), with a yes; the user tries both mushafs on the iPhone.
3. `/code-review`, then **with the user's yes**: merge into `main`, deploy the public `tilawati`, republish the
   project page.
4. Afterwards, `tilawati-v2` builds from this same code with Warsh as its default: the bench for each new set of
   Warsh files before it goes public.
