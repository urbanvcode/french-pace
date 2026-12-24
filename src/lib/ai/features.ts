// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Every AI feature, with the name a learner sees when its call gets its own queue
 * row. `generate()` requires one, so no call can run unnamed.
 */
export const AI_FEATURES = {
  // Activities
  "activity-draft": "Rédaction d’une activité",
  "activity-repair": "Correction d’une activité",
  "activity-review": "Relecture d’une activité",
  "activity-marking": "Correction des réponses",
  "grammar-activity": "Rédaction d’une activité de grammaire",
  "reading-set-writing": "Rédaction des textes d’une lecture",
  "reading-set-check": "Relecture des questions d’une lecture",
  "spoken-script": "Écriture d’un dialogue ou d’un texte",
  "listening-questions": "Questions d’une écoute",
  "listening-check": "Relecture d’une écoute",
  "atelier-writing": "Rédaction d’un atelier",
  "atelier-check": "Vérification des réponses d’un atelier",
  "atelier-marking": "Correction d’un petit texte",
  "atelier-example": "Autre exemple de texte",
  "revanche-writing": "Phrases sur un point faible",
  "listening-factual-source": "Recherche d’une source pour l’écoute",
  "listening-factual-audit": "Vérification des faits de l’écoute",
  "speaking-notes": "Vérification des notes d’expression orale",
  "speaking-swap": "Adaptation d’une activité orale à l’autre rôle",
  "voice-director": "Préparation de la voix",
  "news-voice-director": "Préparation de la voix de l’actualité",
  // Lessons
  "link-analysis": "Analyse d’un lien",
  "link-punctuation": "Ponctuation d’une transcription",
  "lesson-deep-analysis": "Analyse approfondie d’une leçon",
  "lesson-themes": "Thèmes d’une leçon",
  "lesson-creator-reading": "Création d’une leçon de lecture",
  "lesson-creator-writing": "Création d’une leçon d’écriture",
  "lesson-creator-speaking": "Création d’une leçon d’expression orale",
  "audio-lesson": "Analyse d’un fichier audio",
  "text-analysis": "Analyse de texte",
  "text-analysis-curate": "Sélection du vocabulaire d’un texte",
  "text-analysis-word": "Analyse d’un mot du texte",
  // One question's answers, explained under its correction (24 Dec 2026).
  "explain-answer": "Explication détaillée d’une réponse",
  "sentence-explanation": "Explication d’une phrase",
  explain: "Explication",
  // Grammar
  "grammar-lesson": "Rédaction d’une leçon de grammaire",
  "grammar-regenerate": "Nouvelle version d’une leçon de grammaire",
  "grammar-examples": "Exemples de grammaire",
  "grammar-ask": "Question de grammaire",
  "grammar-analyze-topic": "Analyse d’un sujet de grammaire",
  "grammar-quiz": "Quiz de grammaire",
  "grammar-lab-lesson": "Leçon du laboratoire de grammaire",
  "grammar-lab-practice": "Exercices du laboratoire de grammaire",
  "grammar-lab-revision": "Révision du laboratoire de grammaire",
  "grammar-lab-ask": "Question au laboratoire de grammaire",
  "studio-lesson": "Leçon du studio de grammaire",
  "studio-exercises": "Exercices du studio de grammaire",
  "studio-examples": "Exemples du studio de grammaire",
  "studio-writing": "Écriture du studio de grammaire",
  // Quizzes and revision
  "quiz-generation": "Création d’un quiz",
  "quiz-explain": "Explication d’une question",
  "revision-practice": "Exercices de révision",
  "practice-diagnosis": "Diagnostic d’entraînement",
  // Words
  "word-card": "Fiche de vocabulaire",
  "word-card-update": "Mise à jour d’une fiche",
  "word-series": "Série de mots",
  "word-lookup": "Recherche d’un mot",
  "word-context-help": "Dans cette phrase",
  "word-translation": "Traduction",
  "word-examples": "Exemples de vocabulaire",
  "word-sentence-check": "Vérification d’une phrase",
  "vocabulary-essentials": "Vocabulaire essentiel",
  "vocabulary-exercise": "Exercice de vocabulaire",
  "vocabulary-quiz": "Quiz de vocabulaire",
  "vocabulary-pack": "Lot de vocabulaire",
  // Conversation and help
  tutor: "Tuteur IA",
  "mini-tutor": "Mini tuteur",
  "tutor-quiz-check": "Vérification d’un quiz du tuteur",
  "tutor-quiz-rewrite": "Réécriture d’un quiz du tuteur",
  "learning-help": "Aide à l’apprentissage",
  // Writing
  "writing-correction": "Correction d’un texte",
  "writing-help": "Aide à la rédaction",
  // Speaking
  "speaking-conversation": "Conversation",
  "speaking-evaluation": "Évaluation orale",
  "speaking-coach-tips": "Conseils d’expression orale",
  "speaking-suggestions": "Suggestions d’expression orale",
  "pronunciation-test": "Test de prononciation",
  // Exams
  "exam-generation": "Création d’un examen",
  "exam-from-source": "Examen à partir d’une source",
  "reading-exam": "Examen de lecture",
  "exam-marking": "Correction d’un examen",
  "exam-turn": "Échange d’examen",
  // Course plan and news
  "course-plan": "Plan de cours",
  "course-plan-preview": "Aperçu du plan de cours",
  "free-french-pick": "Suggestion du Français libre",
  "news-study-pack": "Étude d’une actualité",
  "news-simplification": "Simplification d’une actualité",
  "news-digest": "Résumé de l’actualité",
  "daily-french": "Français du jour",
  // Plumbing
  "connection-test": "Test de connexion IA",
  /** A row saved before calls were named, or a direct call into the queue. */
  "unnamed-saved-call": "Ancienne requête IA",
} as const;

/** Engine jobs are named by their recipe, which every job must have. */
export type AIFeature = keyof typeof AI_FEATURES | `recipe:${string}`;

/** Per-profile settings come later. Every call already carries this. */
export const DEFAULT_PROFILE_ID = "default";

/** The label of rows saved before calls were named. Only the display changes. */
const OLD_UNNAMED_LABEL = "Génération IA";

export const isAIFeature = (value: unknown): value is AIFeature =>
  typeof value === "string" &&
  (value in AI_FEATURES || /^recipe:./u.test(value));

export function aiFeatureLabel(feature: AIFeature) {
  return feature in AI_FEATURES
    ? AI_FEATURES[feature as keyof typeof AI_FEATURES]
    : "Génération d’une activité";
}

/** What the queue list shows for a saved label. */
export const displayedQueueLabel = (label: string) =>
  label === OLD_UNNAMED_LABEL ? AI_FEATURES["unnamed-saved-call"] : label;
