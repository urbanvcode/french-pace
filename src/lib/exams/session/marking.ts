// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Marks a finished attempt. Scoring itself lives behind estimateComprehension; 13.4 owns it.
import type { Config, Unit } from "@/lib/competency-exam";
import {
  estimateComprehension,
  type ExamName,
  type LevelEstimate,
} from "@/lib/exam-scoring";
import type { ExamUnit, Letter } from "@/lib/reading-exam";
import type { AttemptResult, AttemptState } from "./state";

export function markListening(
  c: Config,
  units: Unit[],
  state: AttemptState,
): AttemptResult {
  const items = units.flatMap((u) =>
    u.questions.map((q) => ({
      level: q.difficultyLevel ?? u.plan.level,
      correct: state.answers[q.id] === q.answer,
    })),
  );
  const breakdown: AttemptResult["breakdown"] = {};
  units.forEach((u) => {
    const row = breakdown[u.plan.type] ?? { correct: 0, total: 0 };
    row.total += u.questions.length;
    row.correct += u.questions.filter(
      (q) => state.answers[q.id] === q.answer,
    ).length;
    breakdown[u.plan.type] = row;
  });
  return {
    score: items.filter((i) => i.correct).length,
    total: items.length,
    unanswered: units
      .flatMap((u) => u.questions)
      .filter((q) => state.answers[q.id] === undefined).length,
    estimate: estimateComprehension(
      c.exam,
      "listening",
      items,
      c.scope === "full" &&
        !state.interrupted &&
        state.consumed.length === units.length,
    ),
    breakdown,
    corrections: units.flatMap((u) =>
      u.questions.map((q) => ({
        id: q.id,
        answer: q.answer,
        evidence: q.evidence,
        explanation: q.explanation,
        distractors: q.distractors,
      })),
    ),
  };
}

export function gradeExam(
  units: ExamUnit[],
  answers: Record<string, Letter>,
  exam: ExamName = "tcf",
  full = false,
) {
  const questions = units.flatMap((u) => u.questions);
  const breakdown = units.reduce<
    Record<string, { correct: number; total: number }>
  >((out, unit) => {
    const item = out[unit.type] ?? { correct: 0, total: 0 };
    item.total += unit.questions.length;
    item.correct += unit.questions.filter(
      (q) => answers[q.id] === q.correctOption,
    ).length;
    out[unit.type] = item;
    return out;
  }, {});
  return {
    score: questions.filter((q) => answers[q.id] === q.correctOption).length,
    total: questions.length,
    unanswered: questions.filter((q) => !answers[q.id]).length,
    breakdown,
    estimate: estimateComprehension(
      exam,
      "reading",
      units.flatMap((u) =>
        u.questions.map((q) => ({
          level: q.difficultyLevel ?? u.difficultyLevel ?? "unknown",
          correct: answers[q.id] === q.correctOption,
        })),
      ),
      full,
    ) as LevelEstimate,
    corrections: questions.map((q) => ({
      id: q.id,
      correctOption: q.correctOption,
      explanation: q.explanation,
      distractorNotes: q.distractorNotes,
      evidence: q.evidence,
    })),
  };
}
export type ExamResult = ReturnType<typeof gradeExam>;
