/**
 * What phonemes.txt says of each word besides its sounds (Tilawa's reference, ref-v3), from the word's written text.
 * Built by vite.config.ts; read by parseReference (src/harakat.ts).
 *
 * - "+": a long letter written at the end (ا ى ي و) that the reference says short, joined to the next word there:
 *   said long at a stop (إلا، ما، في), so a madd heard there isn't one added.
 * - "=a" / "=i" / "=u": the case ending of an ayah's last word. The reference has that word as at a stop (no ending);
 *   a reciter going on into the next ayah says this ending, and only this one.
 */
const MARKS = "[\\u064B-\\u065F\\u0670\\u06D6-\\u06ED]*";
const LONG_AT_END = new RegExp(`[اىيو]${MARKS}$`);
const ENDING: Record<string, string> = { "َ": "a", "ِ": "i", "ُ": "u", "ً": "a", "ٍ": "i", "ٌ": "u" };

export function annotate(text: string, sounds: string, ayahEnd: boolean): string {
  let out = sounds;
  if (/[aiu]$/.test(sounds) && LONG_AT_END.test(text)) out += "+";
  if (ayahEnd && !/[aiuAIU]$/.test(sounds)) {
    // The haraka on the word's last letter (tanween included): among the marks after it, not an earlier letter's
    // (وَٱقْتَرِب ends on a sukun written as nothing).
    const marks = new RegExp(`${MARKS}$`).exec(text)![0];
    const last = [...marks].reverse().find((c) => /[ً-ْ]/.test(c));
    const e = last && ENDING[last];
    if (e) out += `=${e}`;
  }
  return out;
}
