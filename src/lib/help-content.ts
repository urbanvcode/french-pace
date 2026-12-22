// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The words of the welcome, the guided tour and Aide, in French and English. One place, so the three
 * always say the same thing. Plain sentences: a first-time learner reads them, not a developer.
 */
export type HelpLang = "fr" | "en";
type Text = Record<HelpLang, string>;

export const welcome = {
  theme: { fr: "Thème", en: "Theme" },
  light: { fr: "Clair", en: "Light" },
  dark: { fr: "Sombre", en: "Dark" },
  system: { fr: "Système", en: "System" },
  menu: { fr: "Menu", en: "Menu" },
  levelNotes: {
    fr: ["Premiers pas", "Au quotidien", "Autonome", "À l’aise", "Avancé", "Maîtrise"],
    en: ["First steps", "Everyday basics", "Independent", "Confident", "Advanced", "Proficient"],
  },
  address: { fr: "Vos phrases d’oral", en: "Your speaking lines" },
  addressFeminine: { fr: "Au féminin", en: "Feminine" },
  addressMasculine: { fr: "Au masculin", en: "Masculine" },
  addressUnset: { fr: "Sans préciser", en: "Not specified" },
  hints: { fr: "Aides en anglais", en: "English hints" },
  autoplay: { fr: "Audio automatique", en: "Audio plays by itself" },
  textSize: { fr: "Taille du texte", en: "Text size" },
  weekdays: { fr: ["L", "M", "M", "J", "V", "S", "D"], en: ["M", "T", "W", "T", "F", "S", "S"] },
  weekdayNames: {
    fr: ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"],
    en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  },
  tryDemo: { fr: "Essayer la démo", en: "Try the demo" },
  openPlan: { fr: "Créer mon programme", en: "Make my plan" },
  startTour: { fr: "Faire la visite", en: "Take the tour" },
};

/** Three first steps, each one line and one way in. */
export type FirstStep = { title: Text; text: Text; href: string; action: Text };
export const firstSteps: FirstStep[] = [
  {
    title: { fr: "Connectez votre IA", en: "Connect your AI" },
    text: {
      fr: "Le plus simple : ChatGPT avec Codex, sur Luna.",
      en: "Simplest: ChatGPT through Codex, on Luna.",
    },
    href: "/settings?tab=ai",
    action: { fr: "IA et connexions", en: "AI & connections" },
  },
  {
    title: { fr: "Réglez votre programme", en: "Set your programme" },
    text: {
      fr: "Votre niveau, votre objectif, votre temps.",
      en: "Your level, your goal, your time.",
    },
    href: "/schedule",
    action: { fr: "Ouvrir Planifier", en: "Open Planifier" },
  },
  {
    title: { fr: "Faites votre journée", en: "Do today's work" },
    text: {
      fr: "Les activités du jour vous attendent à l'accueil.",
      en: "Today's activities wait on Home.",
    },
    href: "/",
    action: { fr: "Tableau de bord", en: "Home" },
  },
];


/** Short questions; the answer opens on a click. */
export type HelpQuestion = { id: string; q: Text; a: Text };
export const helpQuestions: HelpQuestion[] = [
  {
    id: "cost",
    q: { fr: "Est-ce que je dois payer ?", en: "Do I have to pay?" },
    a: {
      fr: "Non, FrenchPace est gratuit. Vous utilisez votre propre IA : un abonnement ChatGPT avec Codex suffit. Les clés API et ElevenLabs sont facultatives, et payées par vous.",
      en: "No, FrenchPace is free. You use your own AI: a ChatGPT plan with Codex is enough. API keys and ElevenLabs are optional, and paid by you.",
    },
  },
  {
    id: "offline",
    q: { fr: "Qu'est-ce qui marche sans IA ?", en: "What works without AI?" },
    a: {
      fr: "Vos mots, vos leçons enregistrées, les révisions, le dictionnaire et vos progrès. Créer du nouveau demande une IA.",
      en: "Your words, saved lessons, reviews, the dictionary and your progress. Creating something new needs an AI.",
    },
  },
  {
    id: "failed",
    q: { fr: "Une génération a échoué", en: "A generation failed" },
    a: {
      fr: "Touchez « Réessayer » dans la file : le travail déjà fait est gardé. Si ça recommence, signalez le problème.",
      en: "Press « Réessayer » (retry) in the queue: work already done is kept. If it happens again, report the problem.",
    },
  },
  {
    id: "signin",
    q: {
      fr: "Codex ou Claude ne répond pas",
      en: "Codex or Claude doesn't answer",
    },
    a: {
      fr: "Vérifiez que vous êtes connecté dans l'outil, puis relancez FrenchPace.",
      en: "Check you are signed in to the tool, then restart FrenchPace.",
    },
  },
  {
    id: "missed",
    q: { fr: "J'ai manqué une journée", en: "I missed a day" },
    a: {
      fr: "Rien n'est perdu : les activités attendent dans « À rattraper ».",
      en: "Nothing is lost: the activities wait in « À rattraper » (catch up).",
    },
  },
  {
    id: "data",
    q: { fr: "Où sont mes données ?", en: "Where is my data?" },
    a: {
      fr: "Sur votre ordinateur, nulle part ailleurs. Seul ce que vous demandez à une IA lui est envoyé.",
      en: "On your computer, nowhere else. Only what you ask an AI is sent to it.",
    },
  },
  {
    id: "backup",
    q: { fr: "Comment sauvegarder ?", en: "How do I back up?" },
    a: {
      fr: "Dans Réglages, Données. Chaque mise à jour fait aussi une copie avant de changer quoi que ce soit.",
      en: "In Réglages, Données. Every update also makes a copy before changing anything.",
    },
  },
];

export const about = {
  title: { fr: "À propos et licences", en: "About & licences" },
  licence: {
    fr: "Gratuit pour tout usage non commercial. Licence PolyForm Noncommercial 1.0.0, © 2026 urbanvcode.",
    en: "Free for any noncommercial use. PolyForm Noncommercial License 1.0.0, © 2026 urbanvcode.",
  },
  others: {
    fr: "Voix, modèles d'IA, données et polices appartiennent à leurs auteurs, sous leurs propres licences. TCF et TEF sont des marques de leurs organismes.",
    en: "Voices, AI models, data and fonts belong to their owners, under their own licences. TCF and TEF are trademarks of their organisations.",
  },
  exams: {
    fr: "TCF et TEF sont des marques de leurs organismes. FrenchPace est indépendant et ses estimations ne sont pas des résultats officiels.",
    en: "TCF and TEF are trademarks of their organisations. FrenchPace is independent and its estimates are not official results.",
  },
  support: {
    fr: "FrenchPace est gratuit et fait sur mon temps libre. S’il vous aide, vous pouvez m’offrir un café.",
    en: "FrenchPace is free and made in my spare time. If it helps you, you can buy me a coffee.",
  },
  readLicence: { fr: "Lire la licence", en: "Read the licence" },
  readNotices: { fr: "Licences des autres", en: "Others' licences" },
  updatesTitle: { fr: "Mises à jour", en: "Updates" },
  updatesCheck: {
    fr: "Chercher une nouvelle version chaque jour",
    en: "Look for a new version daily",
  },
  checkNow: { fr: "Vérifier maintenant", en: "Check now" },
  upToDate: {
    fr: "Vous avez la dernière version.",
    en: "You have the latest version.",
  },
  newer: {
    fr: "Nouvelle version disponible : {v}.",
    en: "New version available: {v}.",
  },
  noRelease: {
    fr: "Aucune version publiée trouvée pour l'instant.",
    en: "No published release found yet.",
  },
  version: { fr: "Version", en: "Version" },
};

export const helpPage = {
  title: { fr: "Aide", en: "Help" },
  lead: {
    fr: "Un guide pour chaque espace et chaque fonctionnalité, les questions fréquentes et le dépannage.",
    en: "A guide to every space and feature, common questions and troubleshooting.",
  },
  replayTour: { fr: "Commencer la visite", en: "Start the tour" },
  tourTitle: { fr: "Visite guidée", en: "Guided tour" },
  spacesLead: {
    fr: "Un guide pour chaque espace du menu : à quoi il sert, pas à pas, astuces et problèmes fréquents.",
    en: "A guide for each space in the menu: what it's for, step by step, tips and common problems.",
  },
  features: { fr: "Fonctionnalités", en: "Features" },
  featuresLead: {
    fr: "Ce qui marche partout dans l'application : le survol des mots, leur menu, la sélection, le tuteur, la recherche…",
    en: "What works everywhere in the app: word hover, the word menu, selection, the tutor, search…",
  },
  more: { fr: "Plus d'aide", en: "More help" },
  film: {
    title: { fr: "Le film de FrenchPace", en: "The FrenchPace film" },
    line: {
      fr: "2 min 39 s : chaque espace en images, du tableau de bord aux examens.",
      en: "2 min 39 s: each space in pictures, from the dashboard to the exams.",
    },
    label: {
      fr: "Le film de FrenchPace 2.0 : chaque espace de l'application, sans narration.",
      en: "The FrenchPace 2.0 film: each space of the app, without narration.",
    },
  },
  allQuestions: {
    title: { fr: "Toutes les questions", en: "All questions" },
    line: { fr: "Rangées par sujet", en: "Sorted by topic" },
  },
  troubleshooting: {
    title: { fr: "Dépannage", en: "Troubleshooting" },
    line: { fr: "Un symptôme, les étapes", en: "A symptom, the steps" },
  },
  glossary: {
    title: { fr: "Glossaire et raccourcis", en: "Glossary and shortcuts" },
    line: { fr: "Les mots et les touches", en: "The words and the keys" },
  },
  tourLead: {
    fr: "Une minute pour découvrir chaque espace du menu, un par un.",
    en: "One minute to discover each space in the menu, one by one.",
  },
  replayWelcome: { fr: "Revoir l'accueil", en: "See the welcome again" },
  report: { fr: "Report a problem", en: "Report a problem" },
  idea: { fr: "Suggest an idea", en: "Suggest an idea" },
  coffee: { fr: "Buy me a coffee", en: "Buy me a coffee" },
  start: { fr: "Bien commencer", en: "Getting started" },
  spaces: { fr: "Guides des espaces", en: "Guides to the spaces" },
  questions: { fr: "Questions fréquentes", en: "Common questions" },
};

export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
