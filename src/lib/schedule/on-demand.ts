// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { dateOrdinal, type Activity } from "./planner";
import { randomInt } from "node:crypto";
import {
  listeningTypes,
  listeningTypeLabels,
  listeningPresentations,
  listeningObjectivesByPresentation,
  listeningPresentationLabels,
} from "./listening-content";
import { speakingTaskCatalog, speakingTaskSpec } from "./speaking-task";
import { writingTaskCatalog, writingTaskSpec } from "./writing-task";

export const onDemandSchema = z
  .object({
    requestId: z.string().uuid(),
    dateKey: z.string().refine((value) => {
      try {
        dateOrdinal(value);
        return true;
      } catch {
        return false;
      }
    }, "Date invalide"),
    skill: z.enum(["grammar", "vocabulary", "reading", "listening", "writing", "speaking"]),
    format: z.enum(["interactive", "writing", "reading", "listening", "speaking"]),
    listeningPresentation: z.enum(listeningPresentations).default("dialogue"),
    listeningType: z.enum(listeningTypes).default("details"),
    listeningObjectives: z
      .array(z.enum(listeningTypes))
      .min(1)
      .max(6)
      .refine(
        (items) => new Set(items).size === items.length,
        "Choisissez des objectifs distincts.",
      )
      .optional(),
    listeningQuestionMode: z.enum(["mcq", "mixed"]).default("mixed"),
    level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
    topic: z.string().trim().max(250).default(""),
    readingPassageCount: z.union([z.literal(1), z.literal(2)]).default(2),
    speakingExam: z.enum(["tcf", "tef", "general"]).default("tcf"),
    speakingTask: z.string().trim().max(30).default("task1"),
    writingExam: z.enum(["tcf", "tef", "general"]).default("tcf"),
    writingTask: z.string().trim().max(30).default("task1"),
    minutes: z.number().int().min(5).max(60),
  })
  .refine(value => (value.skill === "speaking") === (value.format === "speaking") && (value.skill !== "speaking" || speakingTaskCatalog[value.speakingExam].tasks.some(task => task.id === value.speakingTask)), { message: "Choisissez une tâche orale de ce parcours et le format speaking.", path: ["speakingTask"] })
  .refine(
    (value) => (value.skill === "listening") === (value.format === "listening"),
    {
      message: "L’écoute nécessite un document sonore et ses questions.",
      path: ["format"],
    },
  )
  .refine(
    (value) =>
      value.skill !== "listening" ||
      (value.listeningObjectives || [value.listeningType]).every((objective) =>
        listeningObjectivesByPresentation[value.listeningPresentation].includes(objective),
      ),
    {
      message: "Un objectif choisi ne convient pas à ce document sonore.",
      path: ["listeningObjectives"],
    },
  )
  .refine(
    (value) =>
      value.skill !== "writing" ||
      (value.format === "writing" &&
        writingTaskCatalog[value.writingExam].tasks.some(
          (task) => task.id === value.writingTask,
        )),
    {
      message: "Choisissez un type d’écrit proposé pour ce parcours.",
      path: ["writingTask"],
    },
  )
  .refine(
    (value) => (value.skill === "reading") === (value.format === "reading"),
    {
      message: "La lecture nécessite le format texte et quiz.",
      path: ["format"],
    },
  );

export function onDemandActivity(
  input: z.infer<typeof onDemandSchema>,
): Activity {
  const topics =
    input.skill === "grammar"
      ? [
          "Opposition et concession",
          "Les temps du passé",
          "Exprimer la cause et la conséquence",
          "Les pronoms compléments",
          "La comparaison",
          "Exprimer une condition",
        ]
      : [
          "Mobilité et environnement",
          "Alimentation et habitudes",
          "Voyages et découvertes",
          "Travail et vie quotidienne",
          "Culture et loisirs",
          "La vie dans une ville",
        ];
  const monologue =
    input.skill === "listening" && input.listeningPresentation !== "dialogue";
  const topic =
    input.topic ||
    (monologue
      ? "Sujet réel choisi par l’IA"
      : topics[randomInt(topics.length)]);
  const objectives = input.listeningObjectives || [input.listeningType];
  const writing =
    input.skill === "writing"
      ? writingTaskSpec({ exam: input.writingExam, task: input.writingTask })
      : null;
  const speaking = input.skill === "speaking" ? speakingTaskSpec({ exam: input.speakingExam, task: input.speakingTask }) : null;
  const primary =
    objectives.find((objective) => objective !== "dictation") || "dictation";
  const type = speaking ? `${speaking.examLabel} · ${speaking.label}` :
    input.format === "listening"
      ? monologue
        ? listeningPresentationLabels[input.listeningPresentation]
        : objectives.length > 1
          ? "Objectifs d’écoute combinés"
          : listeningTypeLabels[primary]
      : writing
        ? `${writing.exam === "general" ? "Écrit" : writing.exam.toUpperCase()} · ${writing.label}`
        : input.format === "writing"
        ? "Production écrite"
        : input.format === "reading"
          ? "Lecture et compréhension"
          : "Quiz ciblé";
  return {
    id: input.requestId,
    skill: input.skill,
    category: input.skill,
    title: type,
    customTopic: topic,
    cefrLevel: input.level,
    minutes: input.minutes,
    learningStage: input.format === "writing" ? "application" : "recognition",
    requestedFormat: input.format,
    ...(input.skill === "listening"
      ? {
          listeningType: primary,
          listeningObjectives: objectives,
          listeningQuestionMode: input.listeningQuestionMode,
          listeningPresentation: input.listeningPresentation,
          listeningReferenceDate: input.dateKey,
        }
      : {}),
    ...(input.skill === "reading"
      ? { readingPassageCount: input.readingPassageCount }
      : {}),
    ...(speaking ? { speakingTask: { exam: speaking.exam, task: speaking.id } } : {}),
    ...(writing ? { writingTask: { exam: writing.exam, task: writing.id } } : {}),
    objective: speaking ? `Préparer vos réponses pour ${speaking.examLabel}, ${speaking.label.toLowerCase()}, puis pratiquer à voix haute.` : writing
      ? `Réaliser une production écrite au format ${writing.examLabel}, ${writing.label.toLowerCase()}.`
      : input.skill === "listening"
      ? "Comprendre un document sonore et repérer les informations utiles."
      : input.skill === "reading"
        ? "Comprendre un texte et justifier ses réponses à partir du document."
        : input.skill === "grammar"
          ? "Reconnaître et employer la notion grammaticale en contexte."
          : "Comprendre et réutiliser le vocabulaire en contexte.",
    guidance: `Pratiquez « ${topic} » au niveau ${input.level}. ${type}, adapté à ${input.minutes} minutes.${input.skill === "listening" ? ` Objectifs : ${objectives.map((objective) => listeningTypeLabels[objective]).join(" ; ")}.` : ""}${writing ? ` ${writing.genre}` : ""}${speaking ? ` ${speaking.genre}` : ""}`,
    focusItems: [topic],
    steps: speaking ? ["Choisissez les réponses et reconstruisez les phrases.", "Écoutez et répétez à voix haute avec le script.", "Simulez la tâche et cochez votre auto-vérification."] : writing
      ? [
          writing.documents
            ? "Lisez la consigne puis chaque document."
            : "Lisez la consigne et repérez le destinataire.",
          `Rédigez ${writing.bounds.min}${writing.bounds.max ? ` à ${writing.bounds.max}` : " mots ou plus"}${writing.bounds.max ? " mots" : ""}, avec vos propres phrases.`,
          "Faites évaluer votre texte, puis réécrivez les passages corrigés.",
        ]
      : [
      input.skill === "listening"
        ? "Écoutez le document une première fois sans transcription."
        : "Lisez la consigne et repérez la notion ciblée.",
      "Réalisez la pratique à votre rythme.",
      "Consultez la correction et réessayez les points difficiles.",
    ],
    checked: false,
  };
}
