import type { Lang } from "./lang";

/**
 * index.html's texts in English and French (its Arabic is written in the page). An element marks its text with
 * data-i18n="key" (data-i18n-html for a text with markup, data-i18n-label / data-i18n-title / data-i18n-placeholder for those attributes).
 * test/i18n-html.test.ts checks every key has both and every entry is used.
 */
export const HTML_TEXTS: Record<string, { en: string; fr: string }> = {
  "name": { en: "تلاوتي · Tilawati", fr: "تلاوتي · Tilawati" },
  "tagline": { en: "Focus on your recitation", fr: "Concentrez-vous sur votre récitation" },
  "tagline-sub": { en: "Recite from memory, we follow you word by word", fr: "Récitez de mémoire, nous vous suivons mot à mot" },
  "tagline-warsh": { en: "In the riwayah of Warsh from Nafi‘, by way of al-Azraq", fr: "Selon la riwaya de Warsh d'après Nafi‘, par la voie d'al-Azraq" },
  "tagline-qalun": { en: "In the riwayah of Qalun from Nafi‘, by way of Abu Nashit", fr: "Selon la riwaya de Qalun d'après Nafi‘, par la voie d'Abu Nashit" },
  "credits-qalun": {
    en: 'The Qalun text is the King Fahd Complex\'s (KFGQPC); its sounds come from the <a href="https://github.com/bachkoutou/riwayat" target="_blank" rel="noopener">Riwayat</a> project (drafts the reciters are reviewing). The mushaf\'s font is Amiri Quran (OFL).',
    fr: 'Le texte de Qalun est celui du Complexe du roi Fahd (KFGQPC) ; sa prononciation vient du projet <a href="https://github.com/bachkoutou/riwayat" target="_blank" rel="noopener">Riwayat</a> (des brouillons que les récitateurs relisent). La police du mushaf est Amiri Quran (OFL).',
  },
  "credits-warsh": {
    en: 'The Warsh text is the King Fahd Complex\'s (KFGQPC); its sounds come from the <a href="https://github.com/bachkoutou/riwayat" target="_blank" rel="noopener">Riwayat</a> project (drafts the reciters are reviewing). The mushaf\'s font is Amiri Quran (OFL).',
    fr: 'Le texte de Warsh est celui du Complexe du roi Fahd (KFGQPC) ; sa prononciation vient du projet <a href="https://github.com/bachkoutou/riwayat" target="_blank" rel="noopener">Riwayat</a> (des brouillons que les récitateurs relisent). La police du mushaf est Amiri Quran (OFL).',
  },
  "demo-title": { en: "Try a recitation", fr: "Essayez une récitation" },
  "example": { en: "Example", fr: "Exemple" },
  "listening": { en: "Listening", fr: "À l'écoute" },
  "hint-start": { en: "Recite a few words, and Tilawa will find your place.", fr: "Récitez quelques mots, et Tilawa trouvera votre passage." },
  "on-device": { en: "On-device", fr: "Sur l'appareil" },
  "notes-title": { en: "Worth a second look", fr: "À revoir" },
  "pocket": { en: "Pocket mode", fr: "Mode poche" },
  "pocket-detail": { en: "Pocket mode (the moon button): a black screen, still listening. Double-tap or long-press to leave. Don't lock the phone with the side button: the microphone would stop.", fr: "Mode poche (le bouton lune) : écran noir, l'écoute continue. Touchez deux fois ou appuyez longuement pour sortir. Ne verrouillez pas le téléphone avec le bouton latéral : le micro s'arrêterait." },
  "loading": { en: "Getting ready…", fr: "Préparation…" },
  "loading-detail": { en: "A one-time download. Next time Tilawa starts at once, even offline.", fr: "Un seul téléchargement. La prochaine fois, Tilawa démarre aussitôt, même hors ligne." },
  "loading-label": { en: "Getting ready", fr: "Préparation" },
  "cancel": { en: "Cancel", fr: "Annuler" },
  "load-error": { en: "Tilawa couldn't get ready.", fr: "Tilawa n'a pas pu se préparer." },
  "load-error-detail": { en: "Check your connection and try again. What was downloaded is kept.", fr: "Vérifiez votre connexion et réessayez. Ce qui a été téléchargé est conservé." },
  "retry": { en: "Try again", fr: "Réessayer" },
  "mic-pending": { en: "Allow the microphone", fr: "Autorisez le micro" },
  "mic-pending-detail": { en: "Choose “Allow” in the browser's prompt. If it doesn't appear, look for the icon next to the address bar.", fr: "Choisissez « Autoriser » dans la fenêtre du navigateur. Si elle n'apparaît pas, regardez l'icône à côté de la barre d'adresse." },
  "mic-blocked": { en: "The microphone is blocked.", fr: "Le micro est bloqué." },
  "listening-detail": { en: "Recite from anywhere. The sound stays on your device.", fr: "Récitez depuis n'importe quel passage. Le son reste sur votre appareil." },
  "replay": { en: "Start over", fr: "Recommencer" },
  "pause": { en: "Pause", fr: "Pause" },
  "close": { en: "Close", fr: "Fermer" },
  "index": { en: "Index", fr: "Index" },
  "index-surahs": { en: "Surahs", fr: "Sourates" },
  "index-juz": { en: "Juz'", fr: "Juz'" },
  "index-athman": { en: "Athman", fr: "Athman" },
  "index-hint": { en: "Choose a place to read it; ▶ then recites from the page shown.", fr: "Choisissez un passage pour le lire ; ▶ récite ensuite depuis la page affichée." },
  "erase": { en: "Clear this session's mistakes", fr: "Effacer les erreurs de la séance" },
  "hifz-label": { en: "Hifz mode: hide the words until you recite them", fr: "Mode hifz : masquer les mots jusqu'à ce que vous les récitiez" },
  "hifz": { en: "Hifz mode", fr: "Mode hifz" },
  "check": { en: "Checking mistakes", fr: "Correction des erreurs" },
  "check-on": { en: "Check mistakes", fr: "Corriger les erreurs" },
  "check-beep": { en: "Beep on a mistake", fr: "Bip à chaque erreur" },
  "check-orange": { en: "Tajweed notes", fr: "Remarques de tajwid" }, // the user's choice, 2026-12-11: what it is, not its colour
  "check-stop": { en: "Stop at a mistake", fr: "S'arrêter à l'erreur" },
  "sessions": { en: "Sessions", fr: "Séances" },
  "new-session": { en: "New session", fr: "Nouvelle séance" },
  "about-1": { en: "Recite the Quran from memory, and تلاوتي Tilawati follows you word by word on the mushaf. If a word is dropped or different, it lights up in red with a beep: you correct it and go on.", fr: "Récitez le Coran de mémoire, et تلاوتي Tilawati vous suit mot à mot sur le mushaf. Si un mot manque ou diffère, il s'allume en rouge avec un bip : vous corrigez et continuez." },
  "about-2": { en: "Your voice never leaves your device: the recognition runs on your phone, with no accounts and no servers. Your sessions are kept with you.", fr: "Votre voix ne quitte jamais votre appareil : la reconnaissance se fait sur votre téléphone, sans compte ni serveur. Vos séances restent chez vous." },
  "share": { en: "Share تلاوتي Tilawati with your loved ones", fr: "Partagez تلاوتي Tilawati avec vos proches" },
  "share-note": { en: "Link copied. Paste it wherever you like.", fr: "Lien copié. Collez-le où vous voulez." },
  "feedback-feature": { en: "💡 Suggest a feature", fr: "💡 Proposer une idée" },
  "feedback-bug": { en: "🐞 Report a problem", fr: "🐞 Signaler un problème" },
  "feedback-note": { en: "On GitHub, with an account there. Nothing is sent from the app.", fr: "Sur GitHub, avec un compte. Rien n'est envoyé depuis l'application." },
  "author": { en: "Made by <bdi>Anis Berejeb</bdi>", fr: "Créé par <bdi>Anis Berejeb</bdi>" },
  "project-page": { en: "Project page", fr: "Page du projet" },
  "code-on-github": { en: "Code on GitHub", fr: "Code sur GitHub" },
  "settings": { en: "Settings", fr: "Réglages" },
  "language": { en: "Language", fr: "Langue" },
  "appearance": { en: "Appearance", fr: "Apparence" },
  "theme-auto": { en: "Automatic (as the phone)", fr: "Automatique (comme le téléphone)" },
  "theme-light": { en: "Light", fr: "Clair" },
  "theme-dark": { en: "Dark", fr: "Sombre" },
  "index-search": { en: "Search the surahs' names", fr: "Chercher dans les noms des sourates" },
  "mushaf-font": { en: "Mushaf font", fr: "Police du mushaf" },
  "font-note": { en: "The font changes once the recitation is over.", fr: "La police change une fois la récitation terminée." },
  "welcome-1": { en: "To learn the Quran, recite to a qualified sheikh, face to face.", fr: "Pour apprendre le Coran, récitez auprès d'un cheikh qualifié, en face à face." },
  "welcome-1-detail": { en: "If you already recite well and your aim is to memorize and revise, Tilawati is for you.", fr: "Si vous récitez déjà correctement et que votre but est de mémoriser et de réviser, Tilawati est fait pour vous." },
  "welcome-2": { en: "It points out mistakes in the words.", fr: "Il signale les erreurs dans les mots." },
  "welcome-2-detail": { en: "A word dropped or changed, or a jump to another place. Your voice never leaves your phone.", fr: "Un mot omis ou changé, ou un saut vers un autre passage. Votre voix ne quitte jamais votre téléphone." },
  "welcome-3": { en: "A help for the hifz, not for tajweed.", fr: "Une aide pour le hifz, pas pour le tajwid." },
  "welcome-3-detail": { en: "It doesn't judge tajweed or the finer points of recitation; it helps you revise what you have memorized.", fr: "Il ne juge ni le tajwid ni les subtilités de la récitation ; il vous aide à réviser ce que vous avez mémorisé." },
  "welcome-4": { en: "Choose your mushaf.", fr: "Choisissez votre mushaf." },
  "welcome-skip": { en: "Skip", fr: "Passer" },
  "welcome-next": { en: "Next", fr: "Suivant" },
  "card-hafs": { en: "Hafs from ‘Asim", fr: "Hafs d'après ‘Asim" },
  "card-warsh": { en: "Warsh from Nafi‘, by way of al-Azraq", fr: "Warsh d'après Nafi‘, par la voie d'al-Azraq" },
  "card-qalun": { en: "Qalun from Nafi‘, by way of Abu Nashit", fr: "Qalun d'après Nafi‘, par la voie d'Abu Nashit" },
  "disclaimer": {
    en: "Tilawati is a help for revising: it is no substitute for reciting to a qualified sheikh, face to face.",
    fr: "Tilawati est une aide à la révision : il ne remplace pas la récitation auprès d'un cheikh qualifié, en face à face.",
  },
  "welcome-again": { en: "What is the app for?", fr: "À quoi sert l'application ?" },
  "experimental": { en: "Experimental", fr: "Expérimental" },
  "experimental-note": {
    en: "Tilawati is in beta. Warsh's and Qalun's rules are drafts until the reciters review them. The app follows the words, not the riwayah's particular forms.",
    fr: "Tilawati est en version bêta. Les règles de Warsh et de Qalun sont des brouillons jusqu'à leur relecture par les récitateurs. L'application suit les mots, pas les formes propres à la riwaya.",
  },
  "mushaf": { en: "Mushaf", fr: "Mushaf" },
  "mushafs": { en: "Mushafs", fr: "Mushafs" },
  "riwayah-hafs": { en: "Hafs from ‘Asim", fr: "Hafs d'après ‘Asim" },
  "riwayah-warsh": { en: "Warsh from Nafi‘, by way of al-Azraq (experimental)", fr: "Warsh d'après Nafi‘, par la voie d'al-Azraq (expérimental)" },
  "riwayah-qalun": { en: "Qalun from Nafi‘, by way of Abu Nashit (experimental)", fr: "Qalun d'après Nafi‘, par la voie d'Abu Nashit (expérimental)" },
  "riwayah-detail": {
    en: "Warsh and Qalun are experimental: their rules are drafts until the reciters review them. Each mushaf (about 15 MB) downloads the first time you open it, then works offline.",
    fr: "Warsh et Qalun sont expérimentaux : leurs règles sont des brouillons jusqu'à leur relecture par les récitateurs. Chaque mushaf (environ 15 Mo) se télécharge à la première ouverture, puis fonctionne hors ligne.",
  },
  install: { en: "Install the app", fr: "Installer l'application" },
  "welcome-wait": { en: "The mushaf and the language change once the recitation is over.", fr: "Le mushaf et la langue changent une fois la récitation terminée." },
  "riwayah-wait": { en: "The mushaf changes once the recitation is over.", fr: "Le mushaf change une fois la récitation terminée." },
  "lang-note": { en: "The language changes once the recitation is over.", fr: "La langue change une fois la récitation terminée." },
  "sound": { en: "Sound", fr: "Son" },
  "advanced": { en: "Advanced", fr: "Avancé" },
  "settings-hint": { en: "Checking mistakes, the beep, stopping at a mistake and tajweed notes: from the ✓ button while reciting.", fr: "Correction des erreurs, bip, arrêt à l'erreur et remarques de tajwid : depuis le bouton ✓ pendant la récitation." },
  "volume": { en: "Volume", fr: "Volume" },
  "test-beep": { en: "Test the beep", fr: "Tester le bip" },
  "volume-tip": { en: "Still too quiet? Turn the iPhone's volume up with its side buttons while listening.", fr: "Toujours trop faible ? Montez le volume de l'iPhone avec ses boutons latéraux pendant l'écoute." },
  "diagnostics": { en: "Diagnostics (experimental)", fr: "Diagnostic (expérimental)" },
  "diag-on": { en: "Record what the model hears in each recitation", fr: "Enregistrer ce que le modèle entend à chaque récitation" },
  "diag-detail": { en: "It stays on your device. After reciting, copy the report and send it. Recording starts with the next recitation, and a recitation stops after 10 minutes.", fr: "Il reste sur votre appareil. Après la récitation, copiez le rapport et envoyez-le. L'enregistrement commence à la prochaine récitation, qui s'arrête après 10 minutes." },
  "backup-title": { en: "Your sessions", fr: "Vos séances" },
  "backup-detail": { en: "Your sessions are kept on this phone only, and deleting the app's icon erases them. Save them to a file (in Files or iCloud Drive), and restore them from it whenever you like.", fr: "Vos séances sont gardées sur ce téléphone seulement, et supprimer l'icône de l'app les efface. Enregistrez-les dans un fichier (dans Fichiers ou iCloud Drive), et restaurez-les quand vous voulez." },
  "backup-save": { en: "Save my sessions to a file", fr: "Enregistrer mes séances dans un fichier" },
  "backup-restore": { en: "Restore my sessions from a file", fr: "Restaurer mes séances depuis un fichier" },
  "diag-copy": { en: "Copy the report", fr: "Copier le rapport" },
  "diag-clear": { en: "Clear the reports", fr: "Effacer les rapports" },
  "tech": { en: "Technical details", fr: "Détails techniques" },
  "runs-on": { en: "Runs on", fr: "Fonctionne avec" },
  "tech-backend": { en: "Not loaded yet. Tilawa uses WebGPU when available, otherwise WebAssembly.", fr: "Pas encore chargé. Tilawa utilise WebGPU si disponible, sinon WebAssembly." },
  "tech-detail": { en: "Flags different, missing and extra words, and skipped passages. It doesn't judge pronunciation or tajweed for now. Your voice stays on your device.", fr: "Signale les mots différents, manquants ou ajoutés, et les passages sautés. N'évalue pas encore la prononciation ni le tajwid. Votre voix reste sur votre appareil." },
  "riwayat-menu": { en: "Help with Warsh and Qalun", fr: "Aider pour Warsh et Qalun" },
  "riwayat-invite": {
    en: "Know a skilled reciter of Warsh or Qalun? Invite them to the <a href=\"https://bachkoutou.github.io/riwayat/#join\" target=\"_blank\" rel=\"noopener\">Riwayat</a> project: reciters review the rules of both riwayat there, so that Tilawati can follow them as it follows Hafs.",
    fr: "Vous connaissez un récitant qui maîtrise Warsh ou Qalun ? Invitez-le au projet <a href=\"https://bachkoutou.github.io/riwayat/#join\" target=\"_blank\" rel=\"noopener\">Riwayat</a> : des récitants y révisent les règles des deux riwayat, pour que Tilawati les suive comme il suit Hafs.",
  },
  "other-projects": { en: "Our other projects", fr: "Nos autres projets" },
  "riwayat-about": { en: "Teaching the model Warsh and Qalun, with skilled reciters as the authority.", fr: "Enseigner Warsh et Qalun au modèle, avec des récitants qualifiés pour référence." },
  "credit": { en: "Built on the open-source <a href=\"https://tilawa.dev\" target=\"_blank\" rel=\"noopener\">Tilawa</a> project (code MIT, model CC BY 4.0).", fr: "Construit sur le projet open source <a href=\"https://tilawa.dev\" target=\"_blank\" rel=\"noopener\">Tilawa</a> (code MIT, modèle CC BY 4.0)." },
  "nav": { en: "Navigation", fr: "Navigation" },
  "continue": { en: "Continue", fr: "Continuer" },
  "more": { en: "More", fr: "Plus" },
  "reading": { en: "Reading", fr: "Lecture" },
  "about": { en: "About", fr: "À propos" },
};

/** Puts the page's texts in `lang` (Arabic: as written). Call first, before code sets texts of its own. */
export function applyHtmlTexts(lang: Lang, root: ParentNode = document): void {
  if (lang === "ar") return;
  const text = (key: string | undefined) => (key && HTML_TEXTS[key]?.[lang]) || null;
  for (const el of root.querySelectorAll<HTMLElement>("[data-i18n]")) {
    const v = text(el.dataset.i18n);
    if (v !== null) el.textContent = v;
  }
  // Static texts from this file only, never from input.
  for (const el of root.querySelectorAll<HTMLElement>("[data-i18n-html]")) {
    const v = text(el.dataset.i18nHtml);
    if (v !== null) el.innerHTML = v;
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-i18n-label]")) {
    const v = text(el.dataset.i18nLabel);
    if (v !== null) el.setAttribute("aria-label", v);
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-i18n-placeholder]")) {
    const v = text(el.dataset.i18nPlaceholder);
    if (v !== null) el.setAttribute("placeholder", v);
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-i18n-title]")) {
    const v = text(el.dataset.i18nTitle);
    if (v !== null) el.setAttribute("title", v);
  }
  if (root === document) document.title = HTML_TEXTS.name[lang];
}
