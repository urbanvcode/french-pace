// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Server only: the per-screen calls. Import through `@/lib/writing/judgement/server`.
// One call per screen: the judgement with that screen's input, turned into what it stores.
import { finalizeReply } from "./finalize";
import { judgeWriting } from "./judge";
import { judgementPrompt } from "./prompt";
import {
  activityResult,
  examTaskResult,
  freeResult,
  practiceJudgementTask,
  practiceResult,
  type PracticeTask,
} from "./adapters";
import type {
  JudgementExtension,
  JudgementInput,
  JudgementTask,
} from "./types";

type Generate = (prompt: string) => Promise<string>;

/** Does a reply look like the judgement's, rather than an older rubric's? A manual reply may be either. */
export function isJudgementReply(raw: unknown) {
  const value = raw as Record<string, unknown> | null;
  return (
    !!value &&
    typeof value === "object" &&
    "onTopic" in value &&
    "level" in value
  );
}

// Practice

export const practiceInput = (
  text: string,
  task: PracticeTask & { documents?: JudgementTask["documents"] },
): JudgementInput => ({
  text,
  task: practiceJudgementTask(task),
});
export const practicePrompt = (text: string, task: PracticeTask) =>
  judgementPrompt(practiceInput(text, task));
export async function judgePractice(
  text: string,
  task: PracticeTask,
  generate: Generate,
  reword?: Generate,
) {
  const { judgement } = await judgeWriting(practiceInput(text, task), generate, undefined, reword);
  return practiceResult(judgement, text, task);
}
/** A reply pasted by the learner (manual mode): checked as a final round, so a bad quote drops, not the reply. */
export function practiceFromReply(
  raw: unknown,
  text: string,
  task: PracticeTask,
) {
  return practiceResult(
    finalizeReply(raw, practiceInput(text, task), undefined, true).judgement,
    text,
    task,
  );
}

// Free

export const freeInput = (text: string): JudgementInput => ({
  text,
  task: null,
});
export const freePrompt = (text: string) => judgementPrompt(freeInput(text));
export async function judgeFree(text: string, generate: Generate, reword?: Generate) {
  const { judgement } = await judgeWriting(freeInput(text), generate, undefined, reword);
  return freeResult(judgement);
}
export const freeFromReply = (raw: unknown, text: string) =>
  freeResult(finalizeReply(raw, freeInput(text), undefined, true).judgement);

// Activity: the mission's result rides along in the same call as an extension.

export const activityInput = (
  text: string,
  instructions: string,
): JudgementInput => ({
  text,
  task: {
    instructions,
    exam: "general",
    type: "activity",
    minWords: null,
    maxWords: null,
  },
});
export const activityPrompt = <A>(
  text: string,
  instructions: string,
  extension: JudgementExtension<A>,
) => judgementPrompt(activityInput(text, instructions), extension);
export async function judgeActivity<A>(
  text: string,
  instructions: string,
  extension: JudgementExtension<A>,
  generate: Generate,
  reword?: Generate,
) {
  const judged = await judgeWriting(
    activityInput(text, instructions),
    generate,
    extension,
    reword,
  );
  return activityResult(judged.judgement, judged.extension as A);
}
export function activityFromReply<A>(
  raw: unknown,
  text: string,
  instructions: string,
  extension: JudgementExtension<A>,
) {
  const judged = finalizeReply(
    raw,
    activityInput(text, instructions),
    extension,
    true,
  );
  return activityResult(judged.judgement, judged.extension as A);
}

// Exam: each task judged on its own, so one task's level isn't pulled by the others.

export type ExamUnit = {
  id: string;
  type: string;
  instructions: string;
  documents?: { title: string; body: string }[];
  min: number | null;
  max: number | null;
};
export const examInput = (
  exam: "tcf" | "tef",
  unit: ExamUnit,
  text: string,
): JudgementInput => ({
  text,
  task: {
    instructions: unit.instructions,
    documents: unit.documents,
    exam,
    type: unit.type,
    minWords: unit.min,
    maxWords: unit.max,
  },
});
export async function judgeExamTask(
  exam: "tcf" | "tef",
  unit: ExamUnit,
  text: string,
  generate: Generate,
  reword?: Generate,
) {
  const { judgement } = await judgeWriting(
    examInput(exam, unit, text),
    generate,
    undefined,
    reword,
  );
  return examTaskResult(judgement, unit, exam);
}

/** Manual mode can't send one prompt per task, so it asks for every task's judgement in one reply. */
export function examManualPrompt(
  exam: "tcf" | "tef",
  tasks: { unit: ExamUnit; text: string }[],
) {
  return [
    `Évaluation formative ${exam.toUpperCase()} Canada, expression écrite : ${tasks.length} tâches, chacune jugée seule, selon les règles ci-dessous. Retourne {"tasks":[{"id": "<id de la tâche>", ...objet de la tâche}]}, dans l'ordre.`,
    ...tasks.map(
      ({ unit, text }) =>
        `=== TÂCHE ${JSON.stringify(unit.id)} ===\n${judgementPrompt(examInput(exam, unit, text))}`,
    ),
  ].join("\n\n");
}
export function examFromManualReply(
  exam: "tcf" | "tef",
  tasks: { unit: ExamUnit; text: string }[],
  raw: unknown,
) {
  const replies = (raw as { tasks?: unknown })?.tasks;
  if (!Array.isArray(replies))
    throw new Error("La réponse doit contenir tasks.");
  return tasks.map(({ unit, text }) => {
    const reply = replies.find(
      (item) => (item as { id?: unknown })?.id === unit.id,
    );
    if (!reply)
      throw new Error(`L'évaluation ne couvre pas la tâche ${unit.id}.`);
    return examTaskResult(
      finalizeReply(reply, examInput(exam, unit, text), undefined, true)
        .judgement,
      unit,
      exam,
    );
  });
}
