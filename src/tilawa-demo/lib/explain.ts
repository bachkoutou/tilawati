import type { CheckerEvent, MemorizationErrorClass } from "@tilawa/core";
import { t } from "../i18n";

/**
 * Plain-language wording for the four memorization classes V1 checks, and Tilawati's own: a Warsh word read the Hafs
 * way, and on the Hafs mushaf a Hafs word read the Warsh way (riwayah-check.ts). Other classes aren't shown.
 */
export const EXPLAIN: Record<MemorizationErrorClass | "hafs_reading" | "warsh_reading", { label: string; text: string }> = {
  wrong_word: { label: t("Different word", "كلمة مختلفة", "Mot différent"), text: t("It sounded like a different word here.", "بدت الكلمة هنا مختلفة.", "On a entendu un autre mot ici.") },
  omitted_word: { label: t("Missed word", "كلمة ناقصة", "Mot manquant"), text: t("This word seems to have been left out.", "يبدو أن هذه الكلمة سقطت.", "Ce mot semble avoir été omis.") },
  added_word: { label: t("Extra word", "كلمة زائدة", "Mot en trop"), text: t("An extra word seems to have been added here.", "يبدو أن كلمة زيدت هنا.", "Un mot semble avoir été ajouté ici.") },
  hafs_reading: { label: t("Hafs reading", "قراءة حفص", "Lecture de Hafs"), text: t("This word was read as in Hafs, not as in Warsh.", "قُرئت هذه الكلمة على رواية حفص، لا على رواية ورش.", "Ce mot a été lu comme dans Hafs, pas comme dans Warsh.") },
  warsh_reading: { label: t("Warsh reading", "قراءة ورش", "Lecture de Warsh"), text: t("This word was read as in Warsh, not as in Hafs.", "قُرئت هذه الكلمة على رواية ورش، لا على رواية حفص.", "Ce mot a été lu comme dans Warsh, pas comme dans Hafs.") },
  skipped_passage: { label: t("Skipped part", "مقطع متخطّى", "Passage sauté"), text: t("Part of the passage seems to have been skipped from here.", "يبدو أن جزءًا من المقطع تُخطّي من هنا.", "Une partie du passage semble avoir été sautée à partir d'ici.") },
};

/** What makes a Warsh word differ from Hafs (Riwayat's hafs-forms.json RULES), for a Hafs or Warsh reading's note. */
export const RULE_LABELS: Record<string, string> = {
  naql: t("Moving the hamza's vowel (naql)", "النقل", "Transfert de la hamza (naql)"),
  ibdal: t("Hamza said as a long vowel (ibdal)", "إبدال الهمزة", "Hamza changée en voyelle longue (ibdal)"),
  hamza: t("The hamza", "الهمز", "La hamza"),
  "silat-mim": t("The mim of the plural joined (sila)", "صلة ميم الجمع", "Mim du pluriel prolongé (sila)"),
  "ya-idafa": t("The ya of possession", "ياء الإضافة", "Le ya de possession"),
  farsh: t("A word read its own way (farsh)", "فرش الحروف", "Lecture propre au mot (farsh)"),
  other: t("Other", "غير ذلك", "Autre"),
};
export const ruleLabel = (rule: string): string => RULE_LABELS[rule] ?? rule;

export const isShown = (e: CheckerEvent): e is CheckerEvent & { errorClass: keyof typeof EXPLAIN } =>
  e.errorClass in EXPLAIN;
