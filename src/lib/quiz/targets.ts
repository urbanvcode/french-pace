// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { skillLabels } from "@/components/quiz/lesson-quiz";
import { listeningTypeLabels } from "@/lib/schedule/listening-content";
import type { QuizItem } from "./schema";

/**
 * What a question trains, named once for every format: the one thing the patterns view groups by.
 * It is read from what the question already stores, never guessed. A question that stores none has
 * no target, and says so instead of being filed under one.
 */
export type QuestionTarget = { id: string; label: string };

/** The grammar task of an activity question, as the learner reads it. */
const taskLabels: Record<string, string> = {
  form_choice: "Choisir la forme",
  contextual_use: "Emploi en contexte",
  contrast_choice: "Contraste de sens",
  sentence_correction: "Corriger la phrase",
  error_detection: "Repérer l’erreur",
  dialogue_completion: "Compléter le dialogue",
  phrase_completion: "Compléter la phrase",
  transformation: "Transformer la phrase",
  agreement_check: "Accord",
  pronoun_choice: "Choisir le pronom",
  preposition_choice: "Choisir la préposition",
};

const sentenceCase = (code: string) => {
  const words = code.trim().replaceAll("_", " ");
  return words.charAt(0).toLocaleUpperCase("fr") + words.slice(1);
};

/**
 * A skill code (a reading exam's `main_idea`, a listening objective such as `chronology`), else the
 * grammar task, else the first grammar point. Free-text learning objectives are left out on purpose:
 * each one is worded for a single question, so no two questions would ever share it.
 */
export function targetOf(targets: QuizItem["targets"]): QuestionTarget | null {
  const skill = targets.skill?.trim();
  if (skill) return { id: `skill:${skill}`, label: skillLabels[skill] ?? listeningTypeLabels[skill as keyof typeof listeningTypeLabels] ?? sentenceCase(skill) };
  const task = targets.questionType?.trim();
  if (task) return { id: `task:${task}`, label: taskLabels[task] ?? sentenceCase(task) };
  const grammar = targets.grammar?.find((point) => point.trim())?.trim();
  if (grammar) return { id: `grammar:${grammar.toLocaleLowerCase("fr")}`, label: grammar };
  return null;
}
