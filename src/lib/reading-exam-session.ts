import type { ExamUnit, Letter } from "./reading-exam";
import {
  estimateComprehension,
  type ExamName,
  type LevelEstimate,
} from "./exam-scoring";
export type ExamAnswers = Record<string, Letter>;
export type AttemptMeta = {
  mode: "practice" | "simulation";
  startedAt: number;
  activePracticeSeconds?: number;
  completedDurationSeconds?: number;
  deadlineAt: number | null;
  index: number;
  flags: string[];
  quizAttemptId?: string;
  result?: ReturnType<typeof gradeExam>;
};
export function gradeExam(
  units: ExamUnit[],
  answers: ExamAnswers,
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
export function isExpired(meta: AttemptMeta, now = Date.now()) {
  return (
    meta.mode === "simulation" &&
    meta.deadlineAt !== null &&
    now >= meta.deadlineAt
  );
}
