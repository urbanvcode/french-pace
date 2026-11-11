/*
 * What « Créer une séance » offers (12.1): names, lines and themes for each competence, moved out of
 * the component so each SkillSetup reads the same words. Data only.
 */
export type LessonSkill = "listening" | "reading" | "writing" | "speaking";
export type Exam = "tcf" | "tef" | "general";
export type Source = "ai" | "rfi" | "youtube" | "website" | "upload" | "text";

export const lessonSkills: LessonSkill[] = ["listening", "reading", "writing", "speaking"];

export const examNames: Record<Exam, string> = {
  tcf: "TCF Canada",
  tef: "TEF Canada",
  general: "Français général",
};

/** What each course means for each competence, under its name. */
export const examLines: Record<LessonSkill, Record<Exam, string>> = {
  listening: {
    tcf: "39 QCM · 35 min · compréhension orale progressive",
    tef: "40 QCM · 40 min · annonces, conversations, chroniques…",
    general: "Questions adaptées au niveau et au document, sans format d’examen",
  },
  reading: {
    tcf: "Documents variés et preuves précises dans le texte",
    tef: "Situations réalistes et compréhension fonctionnelle",
    general: "Progression libre sans contrainte d’examen",
  },
  writing: {
    tcf: "Messages, récits et comparaison de points de vue",
    tef: "Suite d’un article et défense d’un point de vue",
    general: "Progression libre sans contrainte d’examen",
  },
  speaking: {
    tcf: "3 tâches orales : entretien, interaction et opinion",
    tef: "2 jeux de rôle : obtenir des renseignements, convaincre",
    general: "Progression libre sans contrainte d’examen",
  },
};

export const levelList = ["A1", "A2", "B1", "B2", "C1", "C2"];
export function levelStage(level: string) {
  return level <= "A2" ? "Fondations" : level <= "B2" ? "Autonome" : "Avancé";
}

export const commonThemes: Record<LessonSkill, string[]> = {
  listening: [
    "services publics et démarches",
    "logement et voisinage",
    "travail et formation",
    "santé et bien-être",
    "mobilité et transports",
    "actualités et société",
  ],
  reading: [
    "vie quotidienne au Canada",
    "travail et nouvelles compétences",
    "environnement et consommation",
    "technologie et société",
    "culture et médias",
    "santé publique",
  ],
  writing: [
    "écrire à un service public",
    "organiser une activité",
    "exprimer une réclamation",
    "donner son opinion",
    "travail et études",
    "logement et voisinage",
  ],
  speaking: [
    "convaincre un collègue ou ami",
    "demande de renseignements au téléphone",
    "débat sur le travail à distance",
    "environnement et mobilité urbaine",
    "immigration et intégration au Canada",
    "logement et colocation",
  ],
};

const opinionThemes = [
  "le télétravail et la qualité de vie",
  "les transports publics en ville",
  "l’usage des écrans chez les jeunes",
  "la place des activités culturelles",
  "les achats locaux et l’environnement",
  "l’équilibre entre travail et vie personnelle",
];

/** Speaking themes follow the task: an interview, an interaction or an argument. */
export function speakingThemes(exam: string, task: string) {
  const byTask: Record<string, string[]> = {
    "tcf:task1": [
      "se présenter et parler de son parcours",
      "son travail ou ses études",
      "ses habitudes et son quotidien",
      "ses loisirs et ses préférences",
      "ses projets et ses motivations",
      "son installation et sa vie au Canada",
    ],
    "tcf:task2": [
      "demander des renseignements sur un logement",
      "se renseigner sur une activité ou un cours",
      "appeler après une petite annonce de travail",
      "organiser une sortie avec un proche",
      "obtenir des informations sur un service public",
      "préparer un voyage ou un déplacement",
    ],
    "tcf:task3": opinionThemes,
    "tef:sectionA": [
      "demander des détails sur une location",
      "se renseigner sur un emploi annoncé",
      "appeler au sujet d’un cours de français",
      "obtenir des informations sur un voyage organisé",
      "se renseigner sur un service ou une activité",
      "demander les conditions d’une petite annonce",
    ],
    "tef:sectionB": [
      "convaincre un ami d’essayer le covoiturage",
      "proposer une activité sportive à un proche",
      "convaincre un collègue de suivre une formation",
      "proposer une sortie culturelle à un ami",
      "encourager un proche à visiter une région",
      "convaincre un ami de participer à un projet",
    ],
    "general:dialogue": [
      "organiser une sortie culturelle avec un ami",
      "choisir une activité pour le week-end",
      "raconter une expérience de voyage et poser des questions",
      "discuter de ses habitudes de travail ou d’études",
      "chercher une solution pratique avec un voisin",
      "parler de ses projets d’installation au Canada",
    ],
    "general:opinion": opinionThemes,
  };
  return byTask[`${exam}:${task}`] || commonThemes.speaking;
}

export function defaultSpeakingTask(exam: string) {
  return exam === "tef" ? "sectionA" : exam === "general" ? "dialogue" : "task2";
}

export type TaskChoice = { id: string; label: string; name: string; hint: string; minutes?: number };

export const writingTasks: Record<Exam, TaskChoice[]> = {
  tcf: [
    { id: "task1", label: "Tâche 1", name: "Message à un destinataire", hint: "Décrire, raconter ou expliquer · registre adapté" },
    { id: "task2", label: "Tâche 2", name: "Récit ou compte rendu", hint: "Relater une expérience et la commenter" },
    { id: "task3", label: "Tâche 3", name: "Comparaison et opinion", hint: "Deux documents · une position argumentée" },
  ],
  tef: [
    { id: "sectionA", label: "Section A", name: "Suite d’un article", hint: "Poursuivre un récit de façon cohérente", minutes: 25 },
    { id: "sectionB", label: "Section B", name: "Point de vue argumenté", hint: "Exprimer et justifier une opinion", minutes: 35 },
  ],
  general: [
    { id: "opinion", label: "Opinion", name: "Texte argumenté", hint: "Défendre une idée avec arguments et exemples" },
    { id: "email", label: "Courriel", name: "Message pratique", hint: "Écrire à un destinataire précis, bon registre" },
    { id: "summary", label: "Synthèse", name: "Résumé organisé", hint: "Rassembler les idées essentielles, concision" },
  ],
};

export const speakingTasks: Record<Exam, TaskChoice[]> = {
  tcf: [
    { id: "task1", label: "Tâche 1", name: "Entretien dirigé", hint: "Se présenter et répondre à l’examinateur · 2 min, sans préparation" },
    { id: "task2", label: "Tâche 2", name: "Interaction", hint: "Obtenir des renseignements · 2 min de préparation, 3 min 30 d’échange" },
    { id: "task3", label: "Tâche 3", name: "Point de vue argumenté", hint: "Défendre une opinion · 4 min 30, sans préparation" },
  ],
  tef: [
    { id: "sectionA", label: "Section A", name: "Demande d’informations", hint: "Obtenir des renseignements au téléphone · 5 min" },
    { id: "sectionB", label: "Section B", name: "Convaincre", hint: "Défendre une proposition et convaincre · 10 min" },
  ],
  general: [
    { id: "dialogue", label: "Dialogue naturel", name: "Échange spontané", hint: "Un échange avec un interlocuteur" },
    { id: "opinion", label: "Monologue argumenté", name: "Présentation d’idées", hint: "Présenter et défendre ses idées" },
  ],
};

export function taskChoice(skill: LessonSkill, exam: string, task: string) {
  const list = (skill === "writing" ? writingTasks : speakingTasks)[(exam as Exam) in examNames ? (exam as Exam) : "general"];
  return list.find((item) => item.id === task);
}

export const readingLengths = [
  { id: "standard", name: "Essentielle", hint: "500–700 mots · quiz de compréhension", questions: 6 },
  { id: "long", name: "Approfondie", hint: "750–950 mots · analyse dense", questions: 9 },
  { id: "intense", name: "Immersion", hint: "950–1200 mots · défi avancé", questions: 12 },
] as const;

export const providerNames: Record<string, string> = {
  manual: "Compte web · échange manuel",
  "gemini-cli": "Gemini CLI",
  "codex-cli": "Codex CLI",
  gemini: "Gemini",
  anthropic: "Claude",
  openai: "OpenAI",
  openrouter: "OpenRouter",
};
