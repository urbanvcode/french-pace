import { duration as examDuration } from "../competency-exam";
import { publicExam } from "../reading-exam";
import { GRAMMAR_TOPICS } from "../grammar-topics";

import { addDays, dateOrdinal, type Activity } from "./planner";

import { vocabularyDraftFor, vocabularyLaunchLink } from "./vocabulary-draft";

import {
  plannerSpeakingTask,
  plannerWritingTask,
  grammarLaunchLink,
} from "./lesson-draft";

export const competencies = [
  "listening",
  "reading",
  "grammar",
  "vocabulary",
  "speaking",
  "writing",
] as const;

export type Competency = (typeof competencies)[number];

export type LearningStage =
  | "discovery"
  | "recognition"
  | "application"
  | "correction"
  | "recall"
  | "simulation";

export const stageLabels: Record<LearningStage, string> = {
  discovery: "Découverte",
  recognition: "Repérage",
  application: "Mise en pratique",
  correction: "Correction",
  recall: "Rappel espacé",
  simulation: "Simulation chronométrée",
};

const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];

const lexicalSets = [
  "un contrat, un entretien, une compétence, un salaire, postuler, se former, négocier, recruter, les horaires, une mission, la reconversion, une équipe",
  "un trajet, les émissions, une piste cyclable, le covoiturage, recycler, préserver, réduire, économiser, durable, renouvelable, les déchets, la biodiversité",
  "une exposition, un spectacle, le patrimoine, un billet, réserver, découvrir, apprécier, interpréter, une œuvre, un festival, la francophonie, une séance",
  "un bail, un loyer, les charges, une caution, déménager, louer, réparer, aménager, un voisin, une résidence, un quartier, le propriétaire",
  "un rendez-vous, les soins, la prévention, une ordonnance, consulter, se reposer, équilibrer, soigner, une habitude, une portion, le bien-être, une allergie",
  "une source, les données, un réseau, un mot de passe, vérifier, publier, protéger, télécharger, fiable, connecté, la désinformation, la confidentialité",
  "une facture, une garantie, un remboursement, une commande, réclamer, comparer, échanger, livrer, le prix, un achat, une remise, le service client",
  "une association, le bénévolat, l'entraide, un engagement, soutenir, participer, partager, accueillir, solidaire, accessible, une collecte, les droits",
].map((row) => row.split(", "));
const themes = [
  "Travail et formation",
  "Mobilité et environnement",
  "Culture et loisirs",
  "Vie quotidienne et logement",
  "Santé et alimentation",
  "Technologies et médias",
  "Consommation et services",
  "Solidarité et vie citoyenne",
];

const situations = [
  "organiser un projet avec votre équipe",
  "demander des renseignements à un service local",
  "comparer deux propositions avec un ami",
  "résoudre un désaccord avec un voisin",
  "raconter une expérience à votre association",
  "défendre une proposition devant un groupe",
  "expliquer une décision à votre responsable",
  "conseiller un proche face à une difficulté",
  "négocier une solution avec un commerçant",
  "présenter une initiative dans votre quartier",
  "préparer une sortie avec des collègues",
  "répondre à une demande d'un nouvel arrivant",
];

const angles = [
  "les avantages et les limites",
  "le coût et les conditions",
  "les causes et les conséquences",
  "les besoins des participants",
  "les étapes et les délais",
  "les objections et les solutions",
  "les différences entre deux options",
  "les informations implicites",
];

const objectives: Record<Competency, string[]> = {
  listening: [
    "Repérer les informations utiles",
    "Distinguer les points de vue",
    "Reconstruire la chronologie",
    "Comprendre une intention implicite",
    "Reconnaître les expressions à l'oral",
  ],

  reading: [
    "Comparer deux documents",
    "Justifier les réponses par le texte",
    "Identifier la thèse et les arguments",
    "Déduire le sens en contexte",
    "Distinguer faits et opinions",
  ],

  grammar: [
    "Découvrir la règle",
    "Choisir la forme correcte",
    "Appliquer la structure",
    "Corriger et expliquer les erreurs",
  ],

  vocabulary: [
    "Découvrir les expressions",
    "Classer les mots en contexte",
    "Réutiliser les expressions",
    "Reformuler sans répétition",
  ],

  speaking: [
    "Demander et préciser",
    "Comparer et conseiller",
    "Défendre une opinion",
    "Raconter et expliquer",
    "Négocier une solution",
  ],

  writing: [
    "Rédiger un message précis",
    "Raconter une expérience",
    "Comparer deux points de vue",
    "Argumenter une proposition",
    "Réviser un texte",
  ],
};

export type EngineConfig = {
  currentLevel: string;
  targetLevel: string;
  currentSubLevel?: "start" | "mid" | "full";
  targetSubLevel?: "start" | "mid" | "full";
  track: "learning" | "exam";
  examType?: string;
  priorityFocus?: string;
  thematicFocus?: string[];
  idPrefix?: string;
};

export type EngineState = {
  counts: Record<string, number>;
  introductions: Map<
    string,
    {
      id: string;
      date: string;
      level: string;
      skill: Competency;
      title: string;
      focusItems: string[];
    }
  >;
  reviews: { concept: string; due: string; interval: number }[];
  slot: number;
  lastSessions: Record<string, number>;
};

export function engineState(): EngineState {
  return {
    counts: {},
    introductions: new Map(),
    reviews: [],
    slot: 0,
    lastSessions: {},
  };
}

export function seedHistory(
  state: EngineState,
  date: string,
  activities: Activity[],
  session = 0,
) {
  for (const a of activities) {
    const skill = a.skill === "immersion" ? "listening" : a.skill;

    state.counts[skill] = (state.counts[skill] || 0) + 1;

    state.slot++;
    state.lastSessions[skill] = session;

    const concept =
      a.conceptId ||
      a.grammarTopicId ||
      (skill === "grammar"
        ? GRAMMAR_TOPICS.find(
            (t) => a.appLink?.includes(`topic=${t.id}`) || a.title === t.title,
          )?.id
        : undefined);

    if (concept && !state.introductions.has(concept)) {
      state.introductions.set(concept, {
        id: a.id,
        date,
        level: a.cefrLevel || "B1",
        skill: skill as Competency,
        title: a.title,
        focusItems: a.focusItems || [],
      });

      for (const interval of [2, 7, 21])
        state.reviews.push({ concept, due: addDays(date, interval), interval });
    }

    if (a.reviewSourceId)
      state.reviews = state.reviews.filter(
        (r) =>
          !(
            state.introductions.get(r.concept)?.id === a.reviewSourceId &&
            r.interval === a.reviewInterval
          ),
      );
  }
}

export function activityDurations(budget: number, review: boolean): number[] {
  if (budget < 20) return [budget];

  const reviewMinutes = review
    ? Math.min(15, Math.max(5, Math.floor(budget * 0.2)))
    : 0;

  const remaining = budget - reviewMinutes;

  const count = Math.max(
    budget <= 40 && !review ? 2 : 1,
    Math.ceil(remaining / (review ? 35 : 32)),
  );

  const base = Math.floor(remaining / count);

  return [
    ...(reviewMinutes ? [reviewMinutes] : []),
    ...Array.from(
      { length: count },
      (_, i) => base + (i < remaining % count ? 1 : 0),
    ),
  ];
}

export function levelAt(config: EngineConfig, progress: number) {
  const from = levels.indexOf(config.currentLevel),
    to = levels.indexOf(config.targetLevel);

  const start =
    from +
    (config.currentSubLevel === "start"
      ? 0
      : config.currentSubLevel === "full"
        ? 0.85
        : 0.4);
  const finish =
    to +
    (config.targetSubLevel === "start"
      ? 0.15
      : config.targetSubLevel === "mid"
        ? 0.5
        : 0.99);
  return levels[
    Math.min(
      to,
      Math.floor(start + Math.max(0, Math.min(1, progress)) * (finish - start)),
    )
  ];
}

export function planSession(
  config: EngineConfig,
  state: EngineState,
  date: string,
  budget: number,
  progress: number,
  session: number,
  idOffset = 0,
): Activity[] {
  const level = levelAt(config, progress);

  const theme = (config.thematicFocus?.length ? config.thematicFocus : themes)[
    Math.floor(session / 5) % (config.thematicFocus?.length || themes.length)
  ];

  state.reviews.sort((a, b) => a.due.localeCompare(b.due));

  const due = state.reviews.find((r) => r.due <= date);

  let durations = activityDurations(budget, !!due);
  const exam =
    config.track === "exam" && ["tcf", "tef"].includes(config.examType || "")
      ? (config.examType as "tcf" | "tef")
      : undefined;
  const simulationSkill = (
    ["listening", "writing", "speaking", "reading"] as const
  )[Math.floor(session / 5) % 4];
  const simulationMinutes = exam
    ? simulationSkill === "reading"
      ? publicExam(
          "",
          {
            exam,
            scope: "full",
            focus: "everyday",
            level: level as "B1",
            theme: "",
            instructions: "",
          },
          [],
        ).durationSeconds / 60
      : examDuration({
          exam,
          skill: simulationSkill,
          scope: "full",
          level: level as "B1",
          theme: "",
          instructions: "",
        }) / 60
    : 0;
  const simulate =
    !!exam &&
    progress >= 0.65 &&
    session % 5 === 4 &&
    budget >= simulationMinutes + 30;
  const simulationIndex = due ? 1 : 0;
  if (simulate) {
    const recall = due ? Math.min(15, Math.floor(budget * 0.2)) : 0;
    const rest = budget - recall - simulationMinutes - 10;
    const count = Math.max(1, Math.ceil(rest / 35));
    durations = [
      ...(recall ? [recall] : []),
      simulationMinutes,
      10,
      ...Array.from(
        { length: count },
        (_, i) => Math.floor(rest / count) + (i < rest % count ? 1 : 0),
      ),
    ];
  }

  const priority =
    config.priorityFocus === "oral" ? "speaking" : config.priorityFocus;

  return durations.map((minutes, index) => {
    const review = index === 0 && due ? due : undefined;

    const source = review
      ? state.introductions.get(review.concept)!
      : undefined;

    // Weighted fair rotation prevents short or one-day-per-week plans starving a skill.

    const timed = simulate && index === simulationIndex;
    const feedback = simulate && index === simulationIndex + 1;
    const overdue = [...competencies]
      .sort(
        (a, b) => (state.lastSessions[a] ?? -1) - (state.lastSessions[b] ?? -1),
      )
      .find((skill) => session - (state.lastSessions[skill] ?? -1) >= 5);
    const skill: Competency =
      timed || feedback
        ? simulationSkill
        : source?.skill ||
          overdue ||
          [...competencies].sort(
            (a, b) =>
              (state.counts[a] || 0) / (a === priority ? 1.7 : 1) -
              (state.counts[b] || 0) / (b === priority ? 1.7 : 1),
          )[0];

    const occurrence = state.counts[skill] || 0;

    state.counts[skill] = occurrence + 1;
    state.lastSessions[skill] = session;

    const slot = state.slot++;

    const situation = situations[slot % situations.length];

    const angle = angles[Math.floor(slot / situations.length) % angles.length];

    let objective = review
      ? `Rappeler sans notes après ${review.interval} jours`
      : objectives[skill][occurrence % objectives[skill].length];

    const eligible = GRAMMAR_TOPICS.filter(
      (t) =>
        levels.indexOf(t.level) >= levels.indexOf(config.currentLevel) &&
        levels.indexOf(t.level) <= levels.indexOf(level),
    );

    const topic =
      skill === "grammar"
        ? (review
            ? GRAMMAR_TOPICS.find((t) => t.id === review.concept)
            : eligible.find((t) => !state.introductions.has(t.id)) ||
              eligible[occurrence % eligible.length]) || GRAMMAR_TOPICS[0]
        : undefined;

    const conceptId = source
      ? review!.concept
      : topic?.id ||
        (skill === "vocabulary"
          ? `lexicon-${theme}-${occurrence % 4}`
          : undefined);

    const known = conceptId ? state.introductions.has(conceptId) : false;

    const stage: LearningStage = timed
      ? "simulation"
      : feedback
        ? "correction"
        : review
          ? "recall"
          : conceptId && !known
            ? "discovery"
            : (["recognition", "application", "correction"] as const)[
                occurrence % 3
              ];

    if (topic && !review)
      objective =
        stage === "discovery"
          ? "Découvrir la règle"
          : stage === "recognition"
            ? "Choisir et justifier les formes"
            : stage === "correction"
              ? "Corriger six erreurs en contexte"
              : "Réemployer la structure sans modèle";

    const focusItems =
      source?.focusItems ||
      (conceptId && known && skill === "vocabulary"
        ? state.introductions.get(conceptId)?.focusItems
        : undefined) ||
      (topic
        ? [topic.concept]
        : skill === "vocabulary"
          ? lexicalSets[Math.floor(session / 5) % lexicalSets.length].slice(
              (occurrence % 4) * 3,
              (occurrence % 4) * 3 + 3,
            )
          : [angle]);

    const subject =
      topic?.title ||
      (skill === "vocabulary"
        ? `${theme} : ${focusItems.slice(0, 2).join(", ")}`
        : theme);
    const scaffold =
      config.currentSubLevel === "start" && progress < 0.25
        ? "Utilisez un modèle et des phrases courtes avant de répondre sans aide."
        : "Préparez quelques mots-clés, puis répondez sans lire un modèle.";

    const task =
      skill === "writing"
        ? config.examType === "tef"
          ? ["sectionA", "sectionB"][occurrence % 2]
          : config.examType === "tcf"
            ? ["task1", "task2", "task3"][occurrence % 3]
            : undefined
        : skill === "speaking"
          ? config.examType === "tef"
            ? ["sectionA", "sectionB"][occurrence % 2]
            : config.examType === "tcf"
              ? ["task2", "task3", "task1"][occurrence % 3]
              : undefined
          : undefined;

    const taskContext =
      task === "task1"
        ? "Présentez votre situation personnelle et adressez un message au destinataire."
        : task === "task2" || task === "sectionA"
          ? "Racontez les faits ou posez des questions pour obtenir les informations nécessaires."
          : task
            ? "Comparez deux points de vue, défendez une position et répondez à une objection."
            : "Donnez deux informations précises et un exemple personnel.";

    const constraints = [
      "en comparant une solution individuelle et une solution collective",
      "en distinguant une urgence et un projet à long terme",
      "en tenant compte d'un budget limité",
      "en proposant une alternative accessible aux débutants",
      "en séparant les faits vérifiables des suppositions",
      "en présentant un compromis entre coût et qualité",
      "en adaptant votre réponse à une personne sceptique",
      "en expliquant ce qui changerait dans un autre contexte",
      "en donnant un exemple de votre propre expérience",
      "en anticipant les conséquences pour deux publics différents",
      "en distinguant obligations et recommandations",
      "en reformulant une objection avant d'y répondre",
    ];

    const constraint = constraints[Math.floor(slot / 7) % constraints.length];
    const title =
      `${timed ? `Épreuve complète ${config.examType?.toUpperCase()} (${minutes} min)` : feedback ? "Analyser les erreurs de la simulation" : stageLabels[stage]} · ${objective} · ${subject} — ${constraint.replace(/^en /, "")} · ${situation}`.slice(
        0,
        250,
      );

    const guidance = `${timed ? `Réalisez une épreuve complète de ${skill} en ${minutes} minutes, sans aide ni interruption. ` : feedback ? "Reprenez la simulation précédente, classez trois erreurs et expliquez leur correction. " : ""}${review ? `Sans consulter vos notes, reprenez « ${source!.title} ». ` : ""}Votre objectif : ${objective.toLowerCase()}. Situation : vous devez ${situation} sur le thème « ${theme} » ; travaillez ${angle}, ${constraint}. ${topic ? `${topic.concept}. ${stage === "discovery" ? "Observez la règle et construisez trois exemples." : stage === "correction" ? "Corrigez six phrases et justifiez chaque choix." : "Choisissez les formes puis réemployez-les dans cinq phrases personnelles."}` : skill === "vocabulary" ? `Travaillez ces expressions : ${focusItems.join(", ")}. Retrouvez leur sens, leurs associations et réutilisez-les dans un dialogue.` : ["listening", "reading"].includes(skill) ? `Préparez ${skill === "listening" ? "un extrait audio ou un dialogue" : "deux textes courts"}, répondez au quiz et justifiez trois réponses avec le document.` : `Votre interlocuteur est ${slot % 2 ? "un responsable de service" : "un membre de votre association"}. ${taskContext}`} ${scaffold} ${config.track === "exam" ? `Préparation ${config.examType?.toUpperCase() || "TCF"} : vérifiez les consignes et analysez les erreurs après la pratique.` : "Vérifiez votre réponse et notez une expression à réutiliser."}`;

    const id = `${config.idPrefix || "v4"}-${date}-${idOffset + index + 1}`;

    const exam =
      config.track === "exam" && ["tcf", "tef"].includes(config.examType || "")
        ? config.examType!
        : "general";

    const a: Activity = {
      id,
      skill,
      title,
      minutes,
      guidance,
      objective,
      conceptId,
      grammarTopicId: topic?.id,
      learningStage: stage,
      practiceFormat: timed
        ? "timed"
        : stage === "recall"
          ? "recall"
          : "focused",
      reviewSourceId: source?.id,
      reviewInterval: review?.interval,
      cefrLevel: source?.level || level,
      category: review ? "review" : skill,
      focusItems,
      steps: [
        scaffold,
        topic
          ? `Travaillez ${topic.concept.toLowerCase()} dans la situation demandée.`
          : `Réalisez la consigne : ${objective.toLowerCase()}.`,
        "Vérifiez les réponses, expliquez une erreur et reprenez le passage concerné.",
      ],
      deliverable: `${objective} : une réponse vérifiée et un exemple corrigé pour ${situation}.`,
      checked: false,
      appLink: topic
        ? `/grammar?topic=${topic.id}&stage=${stage}`
        : `/${skill}`,
      appLinkLabel: topic ? "Ouvrir cette notion" : "Préparer cette activité",
    };

    if (["reading", "listening", "writing", "speaking"].includes(skill))
      a.lessonDraft = {
        skill: skill as "reading" | "listening" | "writing" | "speaking",
        theme,
        instructions: guidance,
        level: a.cefrLevel!,
        exam,
        task: timed
          ? undefined
          : task ||
            (skill === "writing"
              ? plannerWritingTask(exam, guidance)
              : skill === "speaking"
                ? plannerSpeakingTask(exam, guidance)
                : undefined),
        readingFormat:
          config.track === "exam" && exam !== "general" && skill === "reading"
            ? "exam"
            : "passage",
        readingScope: timed ? "full" : "short",
        readingFocus: ["everyday", "professional", "press"][occurrence % 3] as
          "everyday" | "professional" | "press",
        listeningScope: timed ? "full" : "short",
        examFormat: timed && skill !== "reading" && skill !== "listening",
      };

    if (skill === "grammar") a.appLink = grammarLaunchLink(a);
    if (skill === "vocabulary") {
      a.vocabularyDraft = vocabularyDraftFor(a);
      a.appLink = vocabularyLaunchLink(a);
    }

    if (conceptId && !known) {
      state.introductions.set(conceptId, {
        id,
        date,
        level,
        skill,
        title: subject,
        focusItems,
      });

      for (const interval of [2, 7, 21])
        state.reviews.push({
          concept: conceptId,
          due: addDays(date, interval),
          interval,
        });
    }

    if (review) state.reviews.splice(state.reviews.indexOf(review), 1);

    return a;
  });
}

export function activityTitleKey(a: Pick<Activity, "skill" | "title">) {
  return `${a.skill}:${a.title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()}`;
}
export function assignmentKey(a: Pick<Activity, "skill" | "guidance">) {
  return `${a.skill}:${(a.guidance || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()}`;
}

export function auditProgramme(
  days: {
    dateKey: string;
    totalMinutes: number;
    isRestDay: boolean;
    activitiesJson: string;
  }[],
  allowLegacyHistory = false,
) {
  const assignments = new Set<string>(),
    introductions = new Set<string>(),
    ids = new Map<string, string>();

  for (const d of days) {
    const activities: Activity[] = JSON.parse(d.activitiesJson);

    if (
      activities.reduce((n, a) => n + a.minutes, 0) !== d.totalMinutes ||
      (d.isRestDay && activities.length)
    )
      throw new Error(`Budget invalide : ${d.dateKey}`);

    for (const a of activities) {
      if (allowLegacyHistory && !a.learningStage) {
        ids.set(a.id, d.dateKey);
        continue;
      }
      if (!competencies.includes(a.skill as Competency) || a.minutes <= 0)
        throw new Error("Compétence ou durée invalide.");

      const key = assignmentKey(a);

      if (assignments.has(key))
        throw new Error(`Consigne répétée : ${a.title}`);

      assignments.add(key);

      if (a.learningStage === "discovery" && a.conceptId) {
        if (introductions.has(a.conceptId))
          throw new Error("Introduction répétée.");
        introductions.add(a.conceptId);
      }

      if (
        a.reviewSourceId &&
        (!ids.has(a.reviewSourceId) ||
          dateOrdinal(ids.get(a.reviewSourceId)!) >= dateOrdinal(d.dateKey))
      )
        throw new Error("Un rappel doit suivre sa découverte.");

      if (ids.has(a.id)) throw new Error("Identifiant d’activité répété.");

      ids.set(a.id, d.dateKey);
    }
  }
}

export { grammarLaunchLink } from "./lesson-draft";
