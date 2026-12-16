// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizQuestion } from "@prisma/client-frenchprep-v4";
import type { ChoiceGrade } from "@/components/quiz-system/choice";
import { toReviewItem, type ReviewItem } from "@/components/quiz-system/results";
import { db } from "@/lib/db";
import { fromQuizQuestionRow } from "@/lib/quiz/exam-adapter";
import { gradeOfItem } from "@/lib/schedule/activity-results";
import { loadAnswerAnalysis } from "@/lib/server/answer-analysis";

/** What a corrected lesson quiz adds for the shared results. It holds the keys, so it is only sent once corrected. */
export type LessonQuizResults = { review: ReviewItem[]; grades: Record<string, ChoiceGrade> };

const parse = (json: string): unknown => {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
};

/**
 * The review and the grades of a finished lesson quiz, from 11.1's analysis of the stored attempt, so
 * the attempt in every shape it was ever stored opens the same way. Null for an attempt that does not
 * exist, was replaced before the end, or can't be read.
 */
export async function lessonQuizResults(attemptId: string): Promise<LessonQuizResults | null> {
  const attempt = await db.quizAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt) return null;
  const parsed = parse(attempt.answersJson) as { answers?: unknown; questions?: unknown; interrupted?: boolean } | null;
  if (parsed?.interrupted) return null;
  const rows: QuizQuestion[] =
    parsed && parsed.answers && Array.isArray(parsed.questions)
      ? (parsed.questions as QuizQuestion[])
      : await db.quizQuestion.findMany({ where: { lessonId: attempt.lessonId } });
  let analysis;
  try {
    analysis = await loadAnswerAnalysis("quiz", attemptId);
  } catch {
    return null;
  }
  const byId = new Map(rows.map((row) => [row.id, row]));
  const grades: Record<string, ChoiceGrade> = {};
  for (const entry of analysis.questions) {
    const row = byId.get(entry.id);
    if (!row) continue;
    try {
      const grade = gradeOfItem(fromQuizQuestionRow(row), entry);
      if (grade) grades[entry.id] = grade as ChoiceGrade;
    } catch {
      // A question that can't be read says so in its review; it just has no grade.
    }
  }
  return { review: analysis.questions.map(toReviewItem), grades };
}
