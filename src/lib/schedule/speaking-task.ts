// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { plannerSpeakingTask } from "./lesson-draft";
import type { Activity } from "./planner";

export type SpeakingExam = "tcf" | "tef" | "general";
export type SpeakingTask = { exam: SpeakingExam; task: string };
type TaskSpec = {
  id: string;
  label: string;
  hint: string;
  genre: string;
  mode: "interaction" | "monologue";
  prepSec: number;
  timeSec: number;
};

export const speakingTaskCatalog: Record<
  SpeakingExam,
  { label: string; tasks: TaskSpec[] }
> = {
  tcf: {
    label: "TCF Canada",
    tasks: [
      {
        id: "task1",
        label: "Tâche 1 · Entretien dirigé",
        hint: "Répondre aux questions sur vous et votre quotidien",
        genre:
          "Entretien dirigé : l’examinateur pose des questions personnelles et le candidat répond avec des détails et exemples sur son quotidien, ses projets et ses expériences.",
        mode: "interaction",
        prepSec: 0,
        timeSec: 120,
      },
      {
        id: "task2",
        label: "Tâche 2 · Exercice en interaction",
        hint: "Poser des questions dans une mise en situation",
        genre:
          "Jeu de rôle : le candidat prend l’initiative et pose des questions à l’examinateur pour obtenir des renseignements précis dans une situation concrète. Les réponses du partenaire permettent des relances naturelles.",
        mode: "interaction",
        prepSec: 120,
        timeSec: 210,
      },
      {
        id: "task3",
        label: "Tâche 3 · Point de vue",
        hint: "Présenter un avis et le justifier",
        genre:
          "Monologue argumenté : prendre position sur une question, développer plusieurs arguments illustrés, nuancer avec une objection et conclure clairement.",
        mode: "monologue",
        prepSec: 0,
        timeSec: 270,
      },
    ],
  },
  tef: {
    label: "TEF Canada",
    tasks: [
      {
        id: "sectionA",
        label: "Section A · Obtenir des informations",
        hint: "Poser environ dix questions sur une annonce",
        genre:
          "Une annonce complète est fournie dans situation. Le candidat téléphone pour obtenir des informations : environ dix questions pertinentes, précises et variées sur cette annonce, avec des relances liées aux réponses.",
        mode: "interaction",
        prepSec: 0,
        timeSec: 300,
      },
      {
        id: "sectionB",
        label: "Section B · Présenter et convaincre",
        hint: "Convaincre un ami et répondre à ses objections",
        genre:
          "Une annonce complète est fournie dans situation. Le candidat la présente à un ami, propose d’y participer et cherche à le convaincre avec des arguments concrets, tout en répondant aux objections de cet ami.",
        mode: "interaction",
        prepSec: 0,
        timeSec: 600,
      },
    ],
  },
  general: {
    label: "Français général",
    tasks: [
      {
        id: "presentation",
        label: "Se présenter",
        hint: "Parler de vous, de vos habitudes et de vos projets",
        genre:
          "Présentation personnelle structurée : ouverture, parcours, quotidien, centres d’intérêt et projets, avec des exemples concrets et une conclusion.",
        mode: "monologue",
        prepSec: 0,
        timeSec: 120,
      },
      {
        id: "situation",
        label: "Situation du quotidien",
        hint: "Échanger au magasin, au téléphone ou dans un service",
        genre:
          "Interaction du quotidien dans un lieu précis (magasin, médecin, téléphone ou administration). Formuler un besoin, poser des questions, demander une précision et conclure poliment avec un registre adapté.",
        mode: "interaction",
        prepSec: 0,
        timeSec: 180,
      },
      {
        id: "story",
        label: "Raconter et donner son avis",
        hint: "Raconter une expérience et expliquer votre point de vue",
        genre:
          "Monologue qui raconte une expérience avec des repères chronologiques puis exprime un avis justifié et une conclusion personnelle.",
        mode: "monologue",
        prepSec: 0,
        timeSec: 180,
      },
    ],
  },
};

export function speakingTaskSpec(value: SpeakingTask) {
  const exam = speakingTaskCatalog[value.exam] ? value.exam : "general";
  const tasks = speakingTaskCatalog[exam].tasks;
  return {
    exam,
    examLabel: speakingTaskCatalog[exam].label,
    ...(tasks.find((item) => item.id === value.task) || tasks[0]),
  };
}

/**
 * How much the learner's model lines must hold so the prepared speech fills the task's time.
 * Seven 30-word lines last about a minute and a half, a third of a 4:30 monologue: the learner
 * then has nothing to say for the rest. The learner's share is their part of the clock (an
 * examiner or partner speaks the rest), at a learner's pace for the level, pauses included.
 */
export function speakingLineLength(value: SpeakingTask, level = "B1") {
  const spec = speakingTaskSpec(value);
  const share =
    spec.mode === "monologue"
      ? 1
      : spec.exam === "tcf" && spec.id === "task1"
        ? 0.75
        : spec.exam === "tef" && spec.id === "sectionA"
          ? 0.45
          : 0.55;
  // Slower than a fluent speaker: a model one can hold in mind, and time to breathe (the user, 25 Dec 2026).
  const perMinute = /^A/iu.test(level) ? 70 : /^C/iu.test(level) ? 105 : 85;
  const total = Math.round((spec.timeSec / 60) * perMinute * share);
  // TEF A keeps its ten questions. Past 80 words a line stops being a turn one can learn, so a
  // long task gets more moments instead (the saved exercise allows ten).
  const moments =
    spec.exam === "tef" && spec.id === "sectionA"
      ? { min: 10, max: 10 }
      : total / 7 <= 80
        ? { min: 6, max: 7 }
        : { min: Math.min(10, Math.ceil(total / 80)), max: Math.min(10, Math.ceil(total / 80)) };
  const target = Math.round(total / moments.max);
  /** Long lines are developed: idea, reason, example, nuance. Short ones stay one reply. */
  const developed = target >= 40;
  return {
    total,
    moments,
    target,
    developed,
    max: Math.max(30, Math.round(target * 1.25)),
    min: developed ? Math.round(target * 0.6) : 0,
  };
}

/** The same sizing as one prompt line, for the single-call generator. */
export function speakingLengthLine(value: SpeakingTask, level = "B1") {
  const size = speakingLineLength(value, level);
  return size.developed
    ? `LONGUEUR : l’épreuve dure ${Math.round((speakingTaskSpec(value).timeSec / 60) * 10) / 10} min. ${size.moments.min === size.moments.max ? size.moments.min : `${size.moments.min} à ${size.moments.max}`} tours ; la première façon naturelle de chaque tour fait ${size.min} à ${size.max} mots en 3 à 5 phrases (idée, raison, exemple concret, nuance), pour un discours d’environ ${size.total} mots. Les deux autres façons sont aussi développées, pour que le piège ne se repère pas à sa longueur.`
    : `LONGUEUR : des répliques qu’on dit à voix haute, ${size.max} mots au plus.`;
}

export function activitySpeakingTask(activity: Activity): SpeakingTask {
  if (activity.speakingTask) return activity.speakingTask;
  const draft = activity.lessonDraft;
  const exam: SpeakingExam =
    draft?.exam === "tcf" || draft?.exam === "tef" ? draft.exam : "general";
  const text = [
    draft?.task,
    draft?.instructions,
    activity.guidance,
    activity.title,
    activity.objective,
  ]
    .filter(Boolean)
    .join(" ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  const selected =
    draft?.task &&
    speakingTaskCatalog[exam].tasks.find((task) => task.id === draft.task)?.id;
  const taskNumber = text.match(/(?:task|tache)\s*([123])/);
  const section = text.match(/section\s*([ab])/);
  const inferred =
    exam === "tcf" && taskNumber
      ? `task${taskNumber[1]}`
      : exam === "tef" && section
        ? `section${section[1].toUpperCase()}`
        : plannerSpeakingTask(exam, text);
  const task =
    selected ||
    (exam === "general"
      ? /story|raconter|recit|avis|opinion/.test(text)
        ? "story"
        : /present|parcours/.test(text)
          ? "presentation"
          : "situation"
      : inferred);
  return { exam, task };
}

export function speakingFormatReminder(activity: Activity) {
  const spec = speakingTaskSpec(activitySpeakingTask(activity));
  return `FORMAT OBLIGATOIRE : "format":"speaking", "task":{"exam":"${spec.exam}","task":"${spec.id}"} (${spec.examLabel} · ${spec.label}). task doit être exactement cet objet de métadonnées, jamais une chaîne de texte. Ne recopiez aucune consigne dans task : les consignes vont dans instructions. Champs : title, activityMission, instructions, instructionsEnglish, situation, role, goal, task, partner éventuel {name,gender,role}, turns (6 à 10), phraseBank (6 à 12), checklist (4 à 6). Chaque tour : partnerFrench/partnerEnglish éventuels, intent (2 à 6 mots français), cueEnglish, options (exactement trois {french,english,fits,note} : deux façons naturelles fits:true et un piège fits:false), keyPhrase:{french,english,tiles,distractors} extraite de la première façon naturelle, sayIt, et followUp {french,english,answerFrench,answerEnglish} sur 2 ou 3 moments. Les tiles dans l’ordre reconstruisent exactement keyPhrase.french ; aucun distracteur ne figure dans les tiles. Aucune réponse à taper, aucun enregistrement, transcription ou jugement de parole.`;
}

/** What a planned oral activity asks of the learner: the workshop's four
 * steps. Nothing is recorded, so plans never ask for a recording or a re-take. */
export const speakingWorkshopSteps = [
  "Apprendre : choisissez comment dire chaque moment et retenez l’expression clé.",
  "Répéter : redites chaque réplique à voix haute pendant la pause.",
  "Jouer la scène : répondez avec l’intention seule, puis comparez.",
  "Simuler : parlez dans le temps de l’épreuve et faites votre bilan.",
];
export const speakingWorkshopDeliverable =
  "Vos répliques préparées, dites à voix haute dans le temps de l’épreuve.";

/** Steps and deliverable shown for an activity; oral activities planned
 * before the workshop still carry recording steps, so they are replaced. */
export function presentedActivityPlan(activity: Activity) {
  return activity.skill === "speaking"
    ? { steps: speakingWorkshopSteps, deliverable: speakingWorkshopDeliverable }
    : { steps: activity.steps || [], deliverable: activity.deliverable };
}
