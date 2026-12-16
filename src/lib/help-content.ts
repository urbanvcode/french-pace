// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The words of the welcome, the guided tour and Aide, in French and English. One place, so the three
 * always say the same thing. Plain sentences: a first-time learner reads them, not a developer.
 */
export type HelpLang = "fr" | "en";
type Text = Record<HelpLang, string>;

export const welcome = {
  title: { fr: "Bienvenue dans FrenchPace", en: "Welcome to FrenchPace" },
  lead: {
    fr: "Votre espace pour apprendre le français, de A1 à C2 : écouter, lire, écrire, parler, et en faire une habitude.",
    en: "Your space to learn French from A1 to C2: listen, read, write, speak, and make it a daily habit.",
  },
  points: [
    {
      fr: "Un programme jour par jour dans Planifier, à votre niveau et selon votre temps.",
      en: "A day-by-day plan in Planifier, at your level and in the time you have.",
    },
    {
      fr: "Des activités créées pour vous par l'IA, avec correction et explications.",
      en: "Activities made for you by AI, with corrections and explanations.",
    },
    {
      fr: "Vos mots, vos leçons et vos progrès restent sur votre ordinateur.",
      en: "Your words, lessons and progress stay on your computer.",
    },
    {
      fr: "Gratuit pour un usage personnel et non commercial.",
      en: "Free for personal, noncommercial use.",
    },
  ] as Text[],
  settingsTitle: { fr: "Vos réglages", en: "Your settings" },
  settingsLead: {
    fr: "Choisissez comment FrenchPace se présente. Tout se voit tout de suite.",
    en: "Choose how FrenchPace looks. Each change shows straight away.",
  },
  settingsLater: {
    fr: "Vous pourrez tout changer plus tard dans Profil ou Réglages.",
    en: "You can change all of this later in Profil or Réglages.",
  },
  language: { fr: "Langue de l'aide", en: "Help language" },
  theme: { fr: "Thème", en: "Theme" },
  light: { fr: "Clair", en: "Light" },
  dark: { fr: "Sombre", en: "Dark" },
  system: { fr: "Système", en: "System" },
  menu: { fr: "Menu", en: "Menu" },
  menuFull: { fr: "Complet", en: "Full" },
  menuCompact: { fr: "Compact", en: "Compact" },
  studyTitle: { fr: "Vos études", en: "Your studies" },
  studyLead: {
    fr: "Dites où vous en êtes : les nouvelles activités, leçons et scènes partent de ce niveau.",
    en: "Tell FrenchPace where you are: new activities, lessons and scenes start from this level.",
  },
  level: { fr: "Votre niveau", en: "Your level" },
  levelNotes: {
    fr: ["Premiers pas", "Au quotidien", "Autonome", "À l’aise", "Avancé", "Maîtrise"],
    en: ["First steps", "Everyday basics", "Independent", "Confident", "Advanced", "Proficient"],
  },
  address: { fr: "Vos phrases d’oral", en: "Your speaking lines" },
  addressHint: {
    fr: "En français, certains mots changent selon qui parle : « je suis ravi » pour un homme, « je suis ravie » pour une femme. Les modèles d’oral prennent votre forme.",
    en: "In French some words change with who is speaking: « je suis ravi » (delighted) for a man, « je suis ravie » for a woman. Model answers in speaking practice use your form.",
  },
  addressFeminine: { fr: "Au féminin", en: "Feminine" },
  addressMasculine: { fr: "Au masculin", en: "Masculine" },
  addressUnset: { fr: "Sans préciser", en: "Not specified" },
  hints: { fr: "Aides en anglais", en: "English hints" },
  autoplay: { fr: "Audio automatique", en: "Audio plays by itself" },
  on: { fr: "Oui", en: "On" },
  off: { fr: "Non", en: "Off" },
  textSize: { fr: "Taille du texte", en: "Text size" },
  textDefault: { fr: "Normale", en: "Normal" },
  textLarge: { fr: "Grande", en: "Large" },
  textLargest: { fr: "Très grande", en: "Largest" },
  nameLabel: { fr: "Votre prénom (facultatif)", en: "Your first name (optional)" },
  nameHint: {
    fr: "Pour vous saluer sur l’accueil. Il reste sur votre ordinateur.",
    en: "To greet you on the home page. It stays on your computer.",
  },
  planTitle: { fr: "Votre programme", en: "Your plan" },
  planLead: {
    fr: "Votre but et votre temps : Planifier en fera un programme jour par jour, dès que votre IA est connectée.",
    en: "Your goal and your time: Planifier turns them into a day-by-day plan once your AI is connected.",
  },
  goal: { fr: "Votre objectif", en: "Your goal" },
  goalDaily: { fr: "Progresser", en: "Improve" },
  goalExam: { fr: "Un examen", en: "An exam" },
  exam: { fr: "Votre examen", en: "Your exam" },
  minutes: { fr: "Par jour", en: "A day" },
  days: { fr: "Vos jours", en: "Your days" },
  weekdays: { fr: ["L", "M", "M", "J", "V", "S", "D"], en: ["M", "T", "W", "T", "F", "S", "S"] },
  weekdayNames: {
    fr: ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"],
    en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  },
  planLater: {
    fr: "Rien ne se crée maintenant : vous retrouverez ces choix dans « Planifier », prêts à confirmer.",
    en: "Nothing is created yet: you’ll find these choices in « Planifier », ready to confirm.",
  },
  startTitle: { fr: "Par où commencer ?", en: "Where to start?" },
  startLead: {
    fr: "Essayez une activité du pack de démo tout de suite, sans IA, ou suivez la visite guidée.",
    en: "Try an activity from the demo pack right now, with no AI, or take the guided tour.",
  },
  tryDemo: { fr: "Essayer la démo", en: "Try the demo" },
  openPlan: { fr: "Créer mon programme", en: "Make my plan" },
  stepDot: { fr: "Étape {n} : {title}", en: "Step {n}: {title}" },
  studyLater: {
    fr: "Rien n’est figé : tout se change plus tard dans « Réglages › Apprentissage », et le niveau aussi pour chaque activité.",
    en: "Nothing is fixed: change any of this later in « Réglages › Apprentissage », and the level for each activity too.",
  },
  aiTitle: { fr: "Connectez votre IA", en: "Connect your AI" },
  aiLead: {
    fr: "FrenchPace ne fournit aucun compte ni crédit : vous utilisez les vôtres. Le plus simple et le plus efficace est votre compte ChatGPT avec l'outil Codex, sur le modèle Luna.",
    en: "FrenchPace includes no accounts or credits: you use your own. The simplest and most efficient is your ChatGPT account through the Codex tool, on the Luna model.",
  },
  aiOptions: [
    {
      fr: "Recommandé : compte ChatGPT via Codex (Luna). Installez Codex, connectez-vous une fois, c'est tout.",
      en: "Recommended: ChatGPT account through Codex (Luna). Install Codex, sign in once, that's it.",
    },
    {
      fr: "Ou votre compte Claude via Claude Code, ou une clé API (payée à l'usage).",
      en: "Or your Claude account through Claude Code, or an API key (paid per use).",
    },
    {
      fr: "Voix premium : seulement avec votre propre clé ElevenLabs. Les voix gratuites restent par défaut.",
      en: "Premium voices: only with your own ElevenLabs key. The free voices stay the default.",
    },
    {
      fr: "Chaque activité est rédigée puis relue avant de vous être montrée : comptez souvent une à quelques minutes, et continuez ailleurs en attendant.",
      en: "Each activity is written then checked before you see it: allow one to a few minutes, and carry on elsewhere meanwhile.",
    },
  ] as Text[],
  connected: { fr: "Prêt", en: "Ready" },
  notConnected: { fr: "Pas encore installé", en: "Not set up yet" },
  openSettings: { fr: "Ouvrir IA et connexions", en: "Open AI & connections" },
  tourTitle: { fr: "Une visite rapide ?", en: "A quick tour?" },
  tourLead: {
    fr: "En une minute, la visite montre chaque espace du menu. Vous pourrez la revoir dans Aide.",
    en: "In a minute, the tour shows each space in the menu. You can replay it from Aide.",
  },
  startTour: { fr: "Faire la visite", en: "Take the tour" },
  skip: { fr: "Passer", en: "Skip" },
  next: { fr: "Suivant", en: "Next" },
  back: { fr: "Précédent", en: "Back" },
  done: { fr: "Terminer", en: "Finish" },
  close: { fr: "Fermer la visite", en: "Close the tour" },
  stepOf: { fr: "Étape {n} sur {total}", en: "Step {n} of {total}" },
};

/** One stop of the tour. `target` is a CSS selector; with none on screen, the card sits in the middle. */
export type TourTone =
  | "flag-1"
  | "flag-3"
  | "listening"
  | "reading"
  | "writing"
  | "speaking"
  | "vocabulary"
  | "grammar";
export type TourStep = {
  target?: string;
  title: Text;
  text: Text;
  mark: string;
  tone: TourTone;
};

const row = (href: string) => `[data-menu-row="${href}"]`;

export const tourSteps: TourStep[] = [
  {
    mark: "menu",
    tone: "flag-1",
    title: { fr: "Le menu", en: "The menu" },
    text: {
      fr: "Tous les espaces sont ici. Le cercle avec le F replie ou ouvre le menu.",
      en: "Every space is here. The circle with the F folds or opens the menu.",
    },
    target: ".menu-logo",
  },
  {
    mark: "/",
    tone: "flag-1",
    target: row("/"),
    title: { fr: "Tableau de bord", en: "Home" },
    text: {
      fr: "Le mot du jour, le programme du jour, les actualités et les mots à revoir.",
      en: "The word of the day, today's plan, the news and the words to review.",
    },
  },
  {
    mark: "/schedule",
    tone: "flag-3",
    target: row("/schedule"),
    title: { fr: "Planifier", en: "Planifier (planner)" },
    text: {
      fr: "Votre programme : niveau actuel et visé, temps disponible, examen. Chaque jour propose ses activités.",
      en: "Your programme: current and target level, time available, exam. Each day offers its activities.",
    },
  },
  {
    mark: "/flashcards",
    tone: "flag-1",
    target: row("/flashcards"),
    title: { fr: "Activités et révision", en: "Activities & review" },
    text: {
      fr: "Créez une activité à la demande, reprenez une tentative ou revoyez vos corrections.",
      en: "Create an activity on demand, resume an attempt or review your corrections.",
    },
  },
  {
    mark: "/vocabulary",
    tone: "vocabulary",
    target: row("/vocabulary"),
    title: { fr: "Vocabulaire", en: "Vocabulary" },
    text: {
      fr: "Le dictionnaire, vos mots, les séries thématiques. Survolez un mot n'importe où pour sa fiche.",
      en: "The dictionary, your words, themed series. Hover a word anywhere to see its card.",
    },
  },
  {
    mark: "/grammar",
    tone: "grammar",
    target: row("/grammar"),
    title: { fr: "Grammaire", en: "Grammar" },
    text: {
      fr: "Des leçons structurées : explications, exemples, erreurs fréquentes et exercices.",
      en: "Structured lessons: explanations, examples, common mistakes and exercises.",
    },
  },
  {
    mark: "skills",
    tone: "listening",
    target: "[data-menu-group]",
    title: { fr: "Compétences", en: "Skills" },
    text: {
      fr: "Écouter, lire, écrire, parler : chaque compétence a son espace, avec entraînement et examens TCF et TEF.",
      en: "Listening, reading, writing, speaking: each has its own space, with practice and TCF and TEF exams.",
    },
  },
  {
    mark: "/easy-news",
    tone: "flag-3",
    target: row("/easy-news"),
    title: { fr: "Actualités faciles", en: "Easy news" },
    text: {
      fr: "Des articles du jour, simplifiés à votre niveau, avec leur vocabulaire et des questions.",
      en: "Today's articles, simplified to your level, with their vocabulary and questions.",
    },
  },
  {
    mark: "/tutor",
    tone: "flag-1",
    target: row("/tutor"),
    title: { fr: "Tuteur IA", en: "AI tutor" },
    text: {
      fr: "Posez une question sur un mot, une règle ou une phrase, quand vous voulez.",
      en: "Ask about a word, a rule or a sentence, whenever you like.",
    },
  },
  {
    mark: "/progress",
    tone: "flag-1",
    target: row("/progress"),
    title: { fr: "Mes progrès", en: "My progress" },
    text: {
      fr: "Votre série, vos badges et ce que vous avez travaillé, compétence par compétence.",
      en: "Your streak, your badges and what you worked on, skill by skill.",
    },
  },
  {
    mark: "tutorBubble",
    tone: "flag-1",
    target: "[data-tutor-launcher]",
    title: { fr: "Le tuteur, partout", en: "The tutor, everywhere" },
    text: {
      fr: "Cette bulle ouvre le tuteur sur n'importe quelle page, pour une question rapide sans quitter ce que vous faites.",
      en: "This bubble opens the tutor on any page, for a quick question without leaving what you are doing.",
    },
  },
  {
    mark: "bell",
    tone: "flag-3",
    target: '[data-shelf-button="bell"]',
    title: { fr: "Notifications", en: "Notifications" },
    text: {
      fr: "Ce qui est prêt, ce qui a échoué, le programme du jour et les nouvelles versions. Pendant une génération, sa progression apparaît aussi en bas.",
      en: "What is ready, what failed, today's plan and new versions. While something is being generated, its progress also shows down here.",
    },
  },
  {
    mark: "mail",
    tone: "flag-1",
    target: '[data-shelf-button="mail"]',
    title: { fr: "Messages", en: "Messages" },
    text: {
      fr: "Une place réservée pour les messages, à venir.",
      en: "A place kept for messages, coming later.",
    },
  },
  {
    mark: "profile",
    tone: "flag-3",
    target: '[data-shelf-button="user"]',
    title: { fr: "Profil", en: "Profile" },
    text: {
      fr: "Votre nom et votre photo, le thème clair ou sombre, le menu complet ou compact, la sauvegarde et « Report a problem ».",
      en: "Your name and picture, light or dark theme, full or compact menu, backup and « Report a problem ».",
    },
  },
  {
    mark: "settings",
    tone: "flag-1",
    target: '[data-footer] a[href="/settings"]',
    title: { fr: "Réglages", en: "Settings" },
    text: {
      fr: "Tous les réglages : IA et connexions, voix et son, apparence, données et sauvegardes. Aussi depuis Profil, « Tous les réglages ».",
      en: "Every setting: AI & connections, voices and sound, appearance, data and backups. Also from Profil, « Tous les réglages ».",
    },
  },
  {
    mark: "/aide",
    tone: "flag-3",
    target: row("/aide"),
    title: { fr: "Aide", en: "Help" },
    text: {
      fr: "Tout est expliqué ici, avec la visite à revoir, les licences et les mises à jour. Bonne étude !",
      en: "Everything is explained here, with the tour to replay, the licences and updates. Enjoy learning!",
    },
  },
];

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
