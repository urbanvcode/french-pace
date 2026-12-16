// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { writingBounds } from "@/lib/generated-content";
import { plannerWritingTask } from "./lesson-draft";
import type { Activity } from "./planner";

export type WritingExam = "tcf" | "tef" | "general";
export type WritingTask = { exam: WritingExam; task: string };

/** Every écrit format the writing studio offers, now also an activity. */
export const writingTaskCatalog: Record<
  WritingExam,
  { label: string; tasks: { id: string; label: string; hint: string; documents: number; genre: string }[] }
> = {
  tcf: {
    label: "TCF Canada",
    tasks: [
      {
        id: "task1",
        label: "Tâche 1 · Message",
        hint: "Décrire, raconter ou expliquer à un destinataire",
        documents: 0,
        genre: "Message qui décrit, raconte ou explique quelque chose à un destinataire explicitement nommé (ami, collègue, voisin).",
      },
      {
        id: "task2",
        label: "Tâche 2 · Récit et avis",
        hint: "Article, courrier ou note sur une expérience",
        documents: 0,
        genre: "Article, courrier ou note qui relate une expérience avec commentaires et opinions, pour un objectif communicatif explicite.",
      },
      {
        id: "task3",
        label: "Tâche 3 · Deux documents",
        hint: "Comparer deux points de vue, puis donner le vôtre",
        documents: 2,
        genre: "Deux documents courts (environ 60 à 90 mots chacun) présentent des points de vue distincts sur le même sujet. La consigne demande de présenter fidèlement les deux positions puis de donner un avis personnel argumenté.",
      },
    ],
  },
  tef: {
    label: "TEF Canada",
    tasks: [
      {
        id: "sectionA",
        label: "Section A · Fait divers",
        hint: "Écrire la suite d’un début d’article",
        documents: 1,
        genre: "Un document donne le début d’un article de fait divers (60 à 90 mots). Le candidat écrit sa SUITE cohérente d’au moins 80 mots, pas un résumé.",
      },
      {
        id: "sectionB",
        label: "Section B · Point de vue",
        hint: "Réagir à une affirmation et argumenter",
        documents: 1,
        genre: "Un document court (affirmation, courrier de lecteur ou extrait de forum) prend position sur une question de société. Le candidat écrit une lettre ou un message qui exprime et défend son point de vue, avec au moins trois arguments.",
      },
    ],
  },
  general: {
    label: "Français général",
    tasks: [
      {
        id: "opinion",
        label: "Texte d’opinion",
        hint: "Prendre position et convaincre",
        documents: 0,
        genre: "Texte d’opinion argumenté sur une question précise, pour un lecteur nommé (blog, journal local, forum).",
      },
      {
        id: "email",
        label: "Courriel",
        hint: "Écrire à une personne pour un but précis",
        documents: 0,
        genre: "Courriel à un destinataire précis, avec un but concret (demander, proposer, s’excuser, réclamer) et un registre adapté.",
      },
      {
        id: "summary",
        label: "Synthèse",
        hint: "Résumer et commenter un document",
        documents: 1,
        genre: "Un document informatif de 120 à 180 mots est fourni. Le candidat en résume fidèlement les idées essentielles avec ses propres mots, puis réagit brièvement.",
      },
    ],
  },
};

export function writingTaskSpec(value: WritingTask) {
  const exam = writingTaskCatalog[value.exam] ? value.exam : "general";
  const tasks = writingTaskCatalog[exam].tasks;
  const spec = tasks.find((item) => item.id === value.task) || tasks[0];
  return {
    exam,
    examLabel: writingTaskCatalog[exam].label,
    ...spec,
    bounds: writingBounds(exam, spec.id),
  };
}

/** The last word of every écrit generation and repair: the root shape. */
export function writingTaskFormatReminder(activity: Activity) {
  const spec = writingTaskSpec(activityWritingTask(activity));
  return `FORMAT OBLIGATOIRE : "format":"writing" (${spec.examLabel} · ${spec.label}). Aucune question, aucun QCM, aucun champ questions : l'apprenant rédige un texte. Champs : title, activityMission, instructions (consigne seule), instructionsEnglish, documents (${spec.documents ? `exactement ${spec.documents}, chacun {title, text}` : "tableau vide"}), suggestedWords (${spec.bounds.suggested}), hints. Les activités déjà faites aujourd'hui servent seulement de contexte pour le thème et les mots du jour.`;
}

/** The écrit format of a writing activity: chosen by the learner, or derived
 * from the planner's draft for older planned activities. */
export function activityWritingTask(activity: Activity): WritingTask {
  if (activity.writingTask) return activity.writingTask;
  const draft = activity.lessonDraft;
  const exam: WritingExam =
    draft?.exam === "tcf" || draft?.exam === "tef" ? draft.exam : "general";
  return {
    exam,
    task:
      draft?.task ||
      plannerWritingTask(exam, [draft?.instructions, activity.guidance].filter(Boolean).join("\n")),
  };
}
