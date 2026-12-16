// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { evaluationSchema } from "../schemas";
import {
  lengthStatus,
  readJudgementHead,
  type JudgementHead,
} from "./judgement";

export { lengthStatus };
import {
  activityWrittenEvaluationSchema,
  type activityAssessmentSchema,
} from "./activity-evaluation";

export const criterionKeys = [
  "task",
  "register",
  "coherence",
  "vocabulary",
  "accuracy",
] as const;
export const criterionLabels: Record<(typeof criterionKeys)[number], string> = {
  task: "Respect de la consigne",
  register: "Registre et destinataire",
  coherence: "Organisation",
  vocabulary: "Vocabulaire",
  accuracy: "Grammaire et orthographe",
};
const criterion = z.object({
  score: z.number().int().min(0).max(20),
  explanation: z.string().min(3),
  evidence: z.string().min(1),
});
export const rigorousEvaluationSchema = evaluationSchema.extend({
  schemaVersion: z.literal(2),
  criteria: z.object({
    task: criterion,
    register: criterion,
    coherence: criterion,
    vocabulary: criterion,
    accuracy: criterion,
  }),
  requirements: z
    .array(
      z.object({
        requirement: z.string().min(2),
        status: z.enum(["met", "partial", "missing"]),
        evidence: z.string().min(1),
      }),
    )
    .min(1)
    .max(15),
  corrections: z
    .array(
      z.object({
        original: z.string().min(1),
        corrected: z.string().min(1),
        explanation: z.string().min(3),
        kind: z.enum(["error", "suggestion"]),
      }),
    )
    .max(100),
  nextSteps: z.array(z.string().min(2)).min(1).max(3),
});
export type ModernEvaluation = z.infer<typeof rigorousEvaluationSchema> & {
  totalScore: number;
  length: {
    count: number;
    min: number | null;
    max: number | null;
    status: string;
  };
  assignment?: unknown;
};
/** What M.2's judgement adds to a stored result. Older results have none of it. */
export type JudgementExtras = {
  judgement?: JudgementHead;
  targetGap?: { target: string; gap: number; line: string } | null;
};
const targetGapSchema = z.object({
  target: z.string(),
  gap: z.number().int(),
  line: z.string().min(1),
});
function judgementExtras(value: Record<string, unknown>): JudgementExtras {
  const judgement = readJudgementHead(value.judgement);
  const gap = targetGapSchema.safeParse(value.targetGap);
  return {
    ...(judgement ? { judgement } : {}),
    ...(gap.success ? { targetGap: gap.data } : {}),
  };
}
export type Evaluation = JudgementExtras &
  Omit<z.infer<typeof evaluationSchema>, "corrections"> &
  Partial<Omit<ModernEvaluation, "corrections" | "schemaVersion">> & {
    schemaVersion?: 2 | 3;
    activityAssessment?: z.infer<typeof activityAssessmentSchema>;
    corrections: Array<
      z.infer<typeof evaluationSchema>["corrections"][number] & {
        kind?: "error" | "suggestion";
      }
    >;
  };
export function readEvaluation(raw: string): Evaluation | null {
  try {
    const value = JSON.parse(raw);
    if (value.schemaVersion === 3)
      return {
        ...activityWrittenEvaluationSchema.parse(value),
        ...judgementExtras(value),
      };
    if (value.schemaVersion === 2) {
      const result = rigorousEvaluationSchema.parse(value);
      return {
        ...result,
        totalScore: criterionKeys.reduce(
          (sum, key) => sum + result.criteria[key].score,
          0,
        ),
        length: value.length,
        assignment: value.assignment,
        ...judgementExtras(value),
      };
    }
    return evaluationSchema.parse(value);
  } catch {
    return null;
  }
}
export function evaluationScore(result: Evaluation) {
  return result.criteria
    ? criterionKeys.reduce((sum, key) => sum + result.criteria![key].score, 0)
    : Math.round(
        (result.scoreGrammar + result.scoreVocabulary + result.scoreCoherence) /
          3,
      );
}
export function finalizeEvaluation(
  raw: unknown,
  text: string,
  task: {
    instructions: string;
    targetCefr: string;
    examType: string;
    promptType: string;
    minWords: number | null;
    maxWords: number | null;
  },
) {
  const result = rigorousEvaluationSchema.parse(raw);
  for (const correction of result.corrections) {
    if (!text.includes(correction.original))
      throw new Error(
        "La correction cite un passage absent de votre texte. Aucun résultat incomplet n’a été enregistré.",
      );
  }
  return {
    ...result,
    scoreGrammar: result.criteria.accuracy.score * 5,
    scoreVocabulary: result.criteria.vocabulary.score * 5,
    scoreCoherence: result.criteria.coherence.score * 5,
    totalScore: criterionKeys.reduce(
      (sum, key) => sum + result.criteria[key].score,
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
  };
}
export function applySafeCorrection(
  text: string,
  original: string,
  corrected: string,
) {
  const start = text.indexOf(original);
  if (!original || start < 0 || text.indexOf(original, start + 1) !== -1)
    return text;
  return text.slice(0, start) + corrected + text.slice(start + original.length);
}
export function textDiff(
  before: string,
  after: string,
): Array<{ kind: "same" | "removed" | "added"; text: string }> {
  // Paragraph/line LCS bounds memory even for the 20,000-character editor limit.
  const a = before.split(/(\n)/),
    b = after.split(/(\n)/);
  if (a.length * b.length > 500000)
    return [
      { kind: "removed", text: before },
      { kind: "added", text: after },
    ];
  const matrix = Array.from(
    { length: a.length + 1 },
    () => new Uint16Array(b.length + 1),
  );
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      matrix[i][j] =
        a[i] === b[j]
          ? matrix[i + 1][j + 1] + 1
          : Math.max(matrix[i + 1][j], matrix[i][j + 1]);
  const result: Array<{ kind: "same" | "removed" | "added"; text: string }> =
    [];
  let i = 0,
    j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      result.push({ kind: "same", text: a[i++] });
      j++;
    } else if (
      i < a.length &&
      (j === b.length || matrix[i + 1][j] >= matrix[i][j + 1])
    )
      result.push({ kind: "removed", text: a[i++] });
    else result.push({ kind: "added", text: b[j++] });
  }
  return result;
}
