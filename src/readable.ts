/**
 * The model's sounds (Tilawa's tokens, tilawa-atomic-v3) as vowelled Arabic, to show a reciter what was expected and
 * what was heard: «مAلiكi» → «مَالِكِ». A short vowel is its mark, a long one its mark and letter, a consonant with no
 * vowel after it a sukun, the same consonant twice a shadda, the hidden noon (ں) a noon. Other tokens are left out.
 */
const FATHA = "َ", DAMMA = "ُ", KASRA = "ِ", SUKUN = "ْ", SHADDA = "ّ";
const SHORT: Record<string, string> = { a: FATHA, i: KASRA, u: DAMMA };
const LONG: Record<string, string> = { A: FATHA + "ا", I: KASRA + "ي", U: DAMMA + "و" };
const CONSONANTS = "ءبتثجحخدذرزسشصضطظعغفقكلمنهوي";

export function readable(sounds: string): string {
  const s = [...sounds].map((c) => (c === "ں" ? "ن" : c)).filter((c) => CONSONANTS.includes(c) || c in SHORT || c in LONG);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c in SHORT) out += SHORT[c];
    else if (c in LONG) out += LONG[c];
    else if (s[i + 1] === c) {
      out += c + SHADDA;
      i++;
      if (!(s[i + 1] in SHORT || s[i + 1] in LONG)) out += SUKUN;
    } else out += c + (s[i + 1] in SHORT || s[i + 1] in LONG ? "" : SUKUN);
  }
  return out.normalize("NFC");
}

/** What was expected and what was heard, readable; a side not known is left out. */
export function said(expected: string | undefined, heard: string | undefined): { expected?: string; heard?: string } {
  return { ...(expected ? { expected: readable(expected) } : {}), ...(heard ? { heard: readable(heard) } : {}) };
}
