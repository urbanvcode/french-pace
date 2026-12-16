// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export const resetGroups = [
  {
    id: "exams",
    fr: "Examens et résultats",
    en: "Exams and results",
    actions: [
      [
        "exams",
        "Examens et tentatives",
        "Exams and attempts",
        "Supprime les séries d’examen, générations en cours et tentatives, pour toutes les compétences.",
        "Deletes exam sets, generation drafts and attempts across all skills.",
      ],
      [
        "exam-attempts",
        "Résultats et tentatives",
        "Results and attempts",
        "Efface les tentatives et chronomètres, en conservant les examens.",
        "Clears exam attempts and timers while keeping exam sets.",
      ],
    ],
  },
  {
    id: "news",
    fr: "Actualités faciles",
    en: "Easy News",
    actions: [
      [
        "easy-news",
        "Articles et éditions",
        "Articles and editions",
        "Supprime toutes les actualités, résumés, analyses et leur progression.",
        "Deletes all news, digests, analyses and progress.",
      ],
      [
        "news-analysis",
        "Analyses et résumés",
        "Analyses and summaries",
        "Efface les fiches, simplifications et résumés du jour. Les articles sont conservés.",
        "Clears study packs, simplifications and digests while keeping articles.",
      ],
      [
        "news-progress",
        "Progression des actualités",
        "News progress",
        "Efface les coches et réponses des articles, en conservant les articles et analyses.",
        "Clears article completion and answers while keeping articles and analyses.",
      ],
    ],
  },
  {
    id: "tutor",
    fr: "Tuteur IA",
    en: "AI tutor",
    actions: [
      [
        "tutor",
        "Historique du tuteur",
        "Tutor history",
        "Efface les conversations et les notes du tuteur, et ses préférences sur cet appareil.",
        "Clears the tutor’s conversations and notes, and its preferences on this device.",
      ],
    ],
  },
  {
    id: "daily",
    fr: "Daily French",
    en: "Daily French",
    actions: [
      [
        "daily",
        "Conversations et tentatives",
        "Conversations and attempts",
        "Supprime les conversations Daily French et leurs tentatives.",
        "Deletes Daily French conversations and attempts.",
      ],
      [
        "daily-attempts",
        "Tentatives uniquement",
        "Attempts only",
        "Efface les réponses et la progression, en conservant les conversations.",
        "Clears answers and progress while keeping conversations.",
      ],
    ],
  },
  {
    id: "vocabulary",
    fr: "Vocabulaire",
    en: "Vocabulary",
    actions: [
      [
        "vocabulary",
        "Tous les mots",
        "All vocabulary",
        "Supprime les mots, listes, séries du jour, packs et leur historique de révision.",
        "Deletes words, lists, daily sets, packs and their review history.",
      ],
      [
        "vocabulary-progress",
        "Progression des mots",
        "Word progress",
        "Remet les mots à apprendre et remet à zéro la répétition espacée, en conservant les mots et listes.",
        "Resets word status and spaced repetition while keeping words and lists.",
      ],
      [
        "vocabulary-lists",
        "Listes personnelles",
        "Custom lists",
        "Supprime les listes et leurs associations, en conservant les mots.",
        "Deletes custom lists and memberships while keeping words.",
      ],
      [
        "vocabulary-packs",
        "Séries et packs",
        "Daily sets and packs",
        "Supprime les séries du jour et les packs, en conservant les mots.",
        "Deletes daily sets and packs while keeping words.",
      ],
      [
        "essentials",
        "Vocabulaire essentiel",
        "Essentials progress",
        "Efface la progression et les séances des thèmes essentiels.",
        "Clears Essentials topic progress and practice sessions.",
      ],
      [
        "exercise-studio",
        "Atelier d’exercices",
        "Exercise studio",
        "Efface les exercices et résultats enregistrés sur cet appareil.",
        "Clears exercises and results saved on this device.",
      ],
    ],
  },
  {
    id: "grammar",
    fr: "Grammaire",
    en: "Grammar",
    actions: [
      [
        "grammar",
        "Notions et exercices",
        "Topics and exercises",
        "Supprime les notions, exercices générés et séances de grammaire.",
        "Deletes grammar topics, generated exercises and grammar sessions.",
      ],
      [
        "grammar-exercises",
        "Exercices générés",
        "Generated exercises",
        "Supprime les séries d’exercices et séances associées, en conservant les notions.",
        "Deletes exercise sets and associated sessions while keeping topics.",
      ],
      [
        "grammar-progress",
        "Historique de grammaire",
        "Grammar history",
        "Efface les séances et réponses, en conservant les notions et exercices.",
        "Clears sessions and answers while keeping topics and exercise sets.",
      ],
    ],
  },
  {
    id: "text-analysis",
    fr: "Analyse de texte",
    en: "Text analysis",
    actions: [
      [
        "text-analysis",
        "Textes et analyses",
        "Texts and analyses",
        "Supprime les textes et analyses enregistrés, en conservant les mots ajoutés au vocabulaire.",
        "Deletes saved texts and analyses while preserving saved vocabulary.",
      ],
    ],
  },
  {
    id: "listening",
    fr: "Écoute",
    en: "Listening",
    actions: [
      [
        "listening",
        "Contenus d’écoute",
        "Listening content",
        "Supprime les leçons d’écoute et leurs quiz et résultats liés.",
        "Deletes listening lessons and their quizzes and linked results.",
      ],
      [
        "listening-history",
        "Quiz d’écoute",
        "Listening quiz history",
        "Efface les réponses aux quiz d’écoute, en conservant les contenus.",
        "Clears listening quiz answers while keeping content.",
      ],
    ],
  },
  {
    id: "reading",
    fr: "Lecture",
    en: "Reading",
    actions: [
      [
        "reading",
        "Contenus de lecture",
        "Reading content",
        "Supprime les leçons de lecture et leurs quiz, examens et résultats liés.",
        "Deletes reading lessons and their quizzes, exams and linked results.",
      ],
      [
        "reading-history",
        "Quiz de lecture",
        "Reading quiz history",
        "Efface les réponses aux quiz des leçons de lecture, en conservant les contenus.",
        "Clears reading lesson quiz answers while keeping content.",
      ],
    ],
  },
  {
    id: "writing",
    fr: "Écrit",
    en: "Writing",
    actions: [
      [
        "writing",
        "Sujets et travaux",
        "Prompts and work",
        "Supprime les sujets, brouillons, aides IA et évaluations écrites.",
        "Deletes prompts, drafts, AI assistance and writing evaluations.",
      ],
      [
        "writing-drafts",
        "Brouillons et aides IA",
        "Drafts and AI assistance",
        "Efface les brouillons, versions assistées et copies de récupération locales.",
        "Clears drafts, assisted versions and local recovery copies.",
      ],
      [
        "writing-results",
        "Évaluations écrites",
        "Writing evaluations",
        "Supprime les évaluations, en conservant sujets et brouillons.",
        "Deletes evaluations while keeping prompts and drafts.",
      ],
    ],
  },
  {
    id: "speaking",
    fr: "Oral",
    en: "Speaking",
    actions: [
      [
        "speaking",
        "Sujets et conversations",
        "Prompts and conversations",
        "Supprime les sujets oraux, résultats et conversations enregistrées sur cet appareil.",
        "Deletes speaking prompts, results and conversations saved on this device.",
      ],
      [
        "speaking-results",
        "Résultats oraux",
        "Speaking results",
        "Supprime les évaluations et tests de prononciation, en conservant les sujets.",
        "Deletes evaluations and pronunciation tests while keeping prompts.",
      ],
      [
        "speaking-local",
        "Conversations locales",
        "Local conversations",
        "Efface les conversations libres et guidées enregistrées sur cet appareil.",
        "Clears free and guided conversations saved on this device.",
      ],
    ],
  },
  {
    id: "lessons",
    fr: "Mes leçons",
    en: "Lessons",
    actions: [
      [
        "lessons",
        "Leçons et analyses",
        "Lessons and analyses",
        "Supprime les leçons, leurs quiz, analyses, notes locales et résultats liés.",
        "Deletes lessons, quizzes, analyses, local notes and linked results.",
      ],
      [
        "lesson-notes",
        "Notes et caches",
        "Notes and caches",
        "Efface les notes, traductions et analyses enregistrées sur cet appareil.",
        "Clears notes, translations and analysis caches on this device.",
      ],
    ],
  },
  {
    id: "revision",
    fr: "Activités & révision",
    en: "Daily revision",
    actions: [
      [
        "revision",
        "Séances de révision",
        "Revision sessions",
        "Supprime les séances et réponses de révision hors examens. Les mots et notions sont conservés.",
        "Deletes non-exam revision sessions and answers. Words and topics are kept.",
      ],
      [
        "review-logs",
        "Journal des mots",
        "Word review log",
        "Efface le journal de révision des mots, sans changer leur progression.",
        "Clears word review logs without changing word progress.",
      ],
    ],
  },
  {
    id: "planner",
    fr: "Planifier",
    en: "Planner",
    actions: [
      [
        "planner",
        "Programmes complets",
        "All programmes",
        "Supprime les programmes, séances, notes et séries d’étude.",
        "Deletes programmes, sessions, notes and streaks.",
      ],
      [
        "planner-progress",
        "Validation et régularité",
        "Completion and streaks",
        "Décoche les activités et remet à zéro les séries d’étude. Les programmes et notes sont conservés.",
        "Unchecks activities and resets streaks. Programmes and notes are kept.",
      ],
      [
        "planner-notes",
        "Notes du programme",
        "Programme notes",
        "Efface uniquement les notes personnelles des séances.",
        "Clears only personal session notes.",
      ],
    ],
  },
  {
    id: "preferences",
    fr: "Préférences et fichiers",
    en: "Preferences and files",
    actions: [
      [
        "preferences",
        "Préférences locales",
        "Local preferences",
        "Rétablit apparence, apprentissage, audio, reconnaissance vocale et préférences d’interface. Les connexions IA sont conservées.",
        "Resets appearance, learning, audio, speech recognition and interface preferences. AI connections are kept.",
      ],
      [
        "audio",
        "Fichiers audio importés",
        "Uploaded audio files",
        "Supprime les fichiers audio importés et leurs liens locaux. Les leçons sont conservées.",
        "Deletes uploaded audio files and their local links while keeping lessons.",
      ],
    ],
  },
] as const;
export const granularResetIds = resetGroups.flatMap((group) =>
  group.actions.map((action) => action[0]),
);
export type GranularResetId =
  (typeof resetGroups)[number]["actions"][number][0];

export function localResetMatches(
  scope: string,
  key: string,
  lessonIds: string[] = [],
): boolean {
  // Connection configuration and credentials never belong to a learning-data reset.
  if (
    /api[-_:]?key|credential|token|auth|provider|connection|endpoint|mcp/i.test(
      key.split("{")[0],
    )
  )
    return false;
  const notes =
    /^frenchprep:(notes|lookup|sentence|selection-explanation|analysis|quiz):/;
  const exams =
    /^(reading-exam-attempt:|exam-(attempt|correction):|frenchprep-reading-exam-draft$|frenchprep:(practice-clock|reading-exam|rfi-exam|exam-|competency-exam))/;
  const speaking = /^frenchprep:speaking/;
  const tutor = /^frenchprep:tutor-/;
  const prefs =
    /^(frenchprep:(appearance|learning-preferences|settings-language|lesson-themes)$|frenchprep[_:](audio|asr|settings)|vocabulary-pronunciation-mode$|frenchprep:speaking:(left-w|right-w))/;
  if (scope === "all")
    return /^(frenchprep[:_-]|reading-exam-attempt:|exam-(attempt|correction):|vocabulary-pronunciation-mode$)/.test(
      key,
    );
  if (scope === "preferences") return prefs.test(key);
  if (
    ["text-analysis", "learning-content"].includes(scope) &&
    /^frenchprep:text-analysis:/.test(key)
  )
    return true;
  if (scope === "tutor") return tutor.test(key);
  if (scope === "exercise-studio") return /^frenchprep-exercise-/.test(key);
  if (
    ["reading", "listening", "reading-history", "listening-history"].includes(
      scope,
    )
  ) {
    const prefixes = scope.endsWith("-history")
      ? ["quiz"]
      : [
          "notes",
          "lookup",
          "sentence",
          "selection-explanation",
          "analysis",
          "quiz",
        ];
    return prefixes.some((prefix) =>
      lessonIds.some(
        (id) =>
          key === `frenchprep:${prefix}:${id}` ||
          key.startsWith(`frenchprep:${prefix}:${id}:`),
      ),
    );
  }
  if (
    ["writing", "writing-drafts", "learning-content"].includes(scope) &&
    /^frenchprep:ai-session:v1:writing:/.test(key)
  )
    return true;
  if (
    ["speaking", "speaking-local", "practice-history"].includes(scope) &&
    speaking.test(key)
  )
    return true;
  if (
    ["exams", "exam-attempts", "practice-history"].includes(scope) &&
    exams.test(key)
  )
    return true;
  if (
    ["writing", "writing-drafts", "learning-content"].includes(scope) &&
    /^frenchprep:writing-/.test(key)
  )
    return true;
  if (
    [
      "lessons",
      "lesson-notes",
      "reading",
      "listening",
      "learning-content",
    ].includes(scope) &&
    notes.test(key)
  )
    return true;
  if (scope === "learning-content")
    return (
      /^frenchprep-exercise-/.test(key) || speaking.test(key) || exams.test(key)
    );
  return false;
}
