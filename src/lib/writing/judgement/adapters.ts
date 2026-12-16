// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Each screen's view of the one judgement. The stored shapes are the ones the screens already read
// (schemaVersion 2 for Practice, Free's, schemaVersion 3 for Activity, the exam's task list), with the
// judgement's head added, so a new result opens where an old one did and an old one still opens.
import { z } from "zod";
import { cefr } from "@/lib/schemas";
import { cefrLevels } from "./finalize";
import {
  judgementCriterionKeys,
  judgementCriterionLabels,
  onTopicVerdicts,
  type JudgementCriterionKey,
} from "./schema";
import type { Cefr, Judgement, JudgementTask } from "./types";
import { lengthStatus } from "./length";
import { faultCategories } from "./categories";

/** What a stored result keeps of the judgement besides its screen's own fields. */
export const judgementHeadSchema = z.object({
  judgementVersion: z.string().min(1),
  onTopic: z.object({ verdict: z.enum(onTopicVerdicts), reason: z.string() }),
  languageLevel: z.object({ cefr, evidence: z.string() }),
  level: cefr,
  offTopicNote: z.string().nullable(),
  droppedQuotes: z.number().int().min(0),
});
export type JudgementHead = z.infer<typeof judgementHeadSchema>;

/** A stored correction's extras: old results have neither, and nothing is invented for them. */
export const storedCorrectionExtras = z.object({
  category: z.enum(faultCategories).optional(),
  span: z
    .object({ start: z.number().int().min(0), end: z.number().int().min(0) })
    .optional(),
});

export function judgementHead(j: Judgement): JudgementHead {
  return {
    judgementVersion: j.judgementVersion,
    onTopic: j.onTopic,
    languageLevel: j.languageLevel,
    level: j.level,
    offTopicNote: j.offTopicNote,
    droppedQuotes: j.droppedQuotes,
  };
}

/** Reads a stored head, or null for a result judged before M.2. */
export function readJudgementHead(value: unknown): JudgementHead | null {
  const parsed = judgementHeadSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const percent = (score: number) => score * 5;
const corrections = (j: Judgement) =>
  j.corrections.map(
    ({ original, corrected, explanation, kind, category, span }) => ({
      original,
      corrected,
      explanation,
      kind,
      category,
      span,
    }),
  );

/**
 * The target, worked out after the judgement and never told to it: how far the text's level is from it.
 * Null when the practice task has no target the app knows.
 */
export function targetGap(target: string | null | undefined, level: Cefr) {
  const goal = cefrLevels.indexOf(target as Cefr);
  if (goal < 0) return null;
  const gap = cefrLevels.indexOf(level) - goal;
  const where =
    gap === 0
      ? "au niveau visé"
      : gap < 0
        ? `${-gap === 1 ? "un niveau" : `${-gap} niveaux`} en dessous`
        : `${gap === 1 ? "un niveau" : `${gap} niveaux`} au-dessus`;
  return {
    target: target as Cefr,
    gap,
    line: `Objectif du sujet : ${target}. Votre texte : ${level}, ${where}.`,
  };
}

export type PracticeTask = {
  instructions: string;
  targetCefr: string;
  examType: string;
  promptType: string;
  minWords: number | null;
  maxWords: number | null;
};

/** The judgement's task for a practice prompt: everything but its target level. */
export function practiceJudgementTask(
  task: PracticeTask & { documents?: JudgementTask["documents"] },
): JudgementTask {
  const exam =
    task.examType === "tcf" || task.examType === "tef"
      ? task.examType
      : "general";
  return {
    instructions: task.instructions,
    documents: task.documents,
    exam,
    type: task.promptType,
    minWords: task.minWords,
    maxWords: task.maxWords,
  };
}

/** Practice: schemaVersion 2's shape, all five criteria, the gap to the target. */
export function practiceResult(j: Judgement, text: string, task: PracticeTask) {
  const criteria = Object.fromEntries(
    judgementCriterionKeys.map((key) => {
      const value = j.criteria[key];
      if (!value) throw new Error(`Le critère ${key} manque.`);
      return [key, value];
    }),
  ) as Record<
    JudgementCriterionKey,
    NonNullable<Judgement["criteria"]["task"]>
  >;
  return {
    schemaVersion: 2 as const,
    estimatedCefr: j.level,
    estimatedNclc: j.nclc,
    scoreGrammar: percent(criteria.accuracy.score),
    scoreVocabulary: percent(criteria.vocabulary.score),
    scoreCoherence: percent(criteria.coherence.score),
    taskAchievement: j.taskAchievement,
    summary: j.summary,
    corrections: corrections(j),
    connectorAudit: j.connectorAudit,
    nextSteps: j.nextSteps,
    rewrite: j.rewrite,
    criteria,
    requirements: j.requirements,
    totalScore: judgementCriterionKeys.reduce(
      (sum, key) => sum + criteria[key].score,
      0,
    ),
    length: lengthStatus(text, task.minWords, task.maxWords),
    assignment: {
      instructions: task.instructions,
      targetCefr: task.targetCefr,
      examType: task.examType,
      promptType: task.promptType,
      minWords: task.minWords,
      maxWords: task.maxWords,
    },
    targetGap: targetGap(task.targetCefr, j.level),
    judgement: judgementHead(j),
  };
}

/** Free: three dimensions on /100, the level's evidence, no task. */
export function freeResult(j: Judgement) {
  return {
    estimatedCefr: j.level,
    estimatedNclc: j.nclc,
    scoreGrammar: percent(j.criteria.accuracy.score),
    scoreVocabulary: percent(j.criteria.vocabulary.score),
    scoreCoherence: percent(j.criteria.coherence.score),
    taskAchievement: j.taskAchievement,
    summary: j.summary,
    corrections: corrections(j),
    connectorAudit: j.connectorAudit,
    nextSteps: j.nextSteps,
    rewrite: j.rewrite,
    levelEvidence: j.languageLevel.evidence,
    judgement: judgementHead(j),
  };
}

/** Activity: schemaVersion 3 with its mission result; the level stored is the text's, never the mission's. */
export function activityResult<A>(j: Judgement, activityAssessment: A) {
  return {
    schemaVersion: 3 as const,
    estimatedCefr: j.level,
    estimatedNclc: j.nclc,
    scoreGrammar: percent(j.criteria.accuracy.score),
    scoreVocabulary: percent(j.criteria.vocabulary.score),
    scoreCoherence: percent(j.criteria.coherence.score),
    taskAchievement: j.taskAchievement,
    summary: j.summary,
    corrections: corrections(j),
    connectorAudit: j.connectorAudit,
    nextSteps: j.nextSteps,
    rewrite: j.rewrite,
    activityAssessment,
    judgement: judgementHead(j),
  };
}

/** The task criterion, named for the task it judges, so labels stay the same on every read. */
export function examTaskCriterionLabel(exam: string, type: string) {
  if (exam === "tcf" && type === "task3")
    return "Comparaison des documents et opinion";
  if (exam === "tef" && type === "sectionA") return "Suite de l'article";
  if (exam === "tef" && type === "sectionB") return "Argumentation";
  return judgementCriterionLabels.task;
}

/** Exam: one task of the list the exam screen reads, with fixed criteria, and now corrections and next steps. */
export function examTaskResult(
  j: Judgement,
  unit: { id: string; type: string },
  exam: string,
) {
  return {
    id: unit.id,
    cefr: j.level,
    criteria: judgementCriterionKeys.flatMap((key) => {
      const value = j.criteria[key];
      if (!value) return [];
      return [
        {
          key,
          label:
            key === "task"
              ? examTaskCriterionLabel(exam, unit.type)
              : judgementCriterionLabels[key],
          band: value.band,
          feedback: value.explanation,
          evidence: value.evidence,
        },
      ];
    }),
    summary: j.offTopicNote ? `${j.offTopicNote} ${j.summary}` : j.summary,
    corrections: corrections(j),
    nextSteps: j.nextSteps,
    judgement: judgementHead(j),
  };
}
