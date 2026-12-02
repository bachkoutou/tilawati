import type { CheckerEvent, MemorizationErrorClass } from "@tilawa/core";
import { t } from "../i18n";

/** Plain-language wording for the four memorization classes V1 checks. Other classes aren't shown. */
export const EXPLAIN: Record<MemorizationErrorClass, { label: string; text: string }> = {
  wrong_word: { label: t("Different word", "كلمة مختلفة", "Mot différent"), text: t("It sounded like a different word here.", "بدت الكلمة هنا مختلفة.", "On a entendu un autre mot ici.") },
  omitted_word: { label: t("Missed word", "كلمة ناقصة", "Mot manquant"), text: t("This word seems to have been left out.", "يبدو أن هذه الكلمة سقطت.", "Ce mot semble avoir été omis.") },
  added_word: { label: t("Extra word", "كلمة زائدة", "Mot en trop"), text: t("An extra word seems to have been added here.", "يبدو أن كلمة زيدت هنا.", "Un mot semble avoir été ajouté ici.") },
  skipped_passage: { label: t("Skipped part", "مقطع متخطّى", "Passage sauté"), text: t("Part of the passage seems to have been skipped from here.", "يبدو أن جزءًا من المقطع تُخطّي من هنا.", "Une partie du passage semble avoir été sautée à partir d'ici.") },
};

export const isShown = (e: CheckerEvent): e is CheckerEvent & { errorClass: MemorizationErrorClass } =>
  e.errorClass in EXPLAIN;
