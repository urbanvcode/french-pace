// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ChoiceGrade } from "@/components/quiz-system/choice";
import { toReviewItem, type ReviewItem } from "@/components/quiz-system/results";
import { db } from "@/lib/db";
import type { RevisionQuestion } from "@/lib/revision";
import { loadAnswerAnalysis } from "@/lib/server/answer-analysis";

/** What a finished Essentials session adds for the shared results. It holds the keys, so it is only sent once the session is over. */
export type EssentialsResults = { review: ReviewItem[]; grades: Record<string, ChoiceGrade> };

/**
 * The review and the grades of a finished Essentials session, from 11.1's analysis of its stored
 * answers. Null for a session that doesn't exist, isn't an Essentials one, isn't finished or can't be read.
 */
export async function essentialsResults(sessionId: string): Promise<EssentialsResults | null> {
  const session = await db.practiceSession.findUnique({ where: { id: sessionId }, select: { kind: true, status: true, questionsJson: true } });
  if (!session || session.kind !== "essentials" || session.status !== "completed") return null;
  let questions: RevisionQuestion[];
  try {
    const parsed: unknown = JSON.parse(session.questionsJson);
    if (!Array.isArray(parsed)) return null;
    questions = parsed as RevisionQuestion[];
  } catch {
    return null;
  }
  let analysis;
  try {
    analysis = await loadAnswerAnalysis("practice", sessionId);
  } catch {
    return null;
  }
  const byId = new Map(questions.map((question) => [question.id, question]));
  const grades: Record<string, ChoiceGrade> = {};
  for (const entry of analysis.questions) {
    const question = byId.get(entry.id);
    if (!question) continue;
    if (entry.verdict !== "correct" && entry.verdict !== "partial" && entry.verdict !== "incorrect") continue;
    grades[entry.id] = {
      verdict: entry.verdict,
      correctIndex: question.correctIndex,
      ...(question.explanation?.trim() ? { why: question.explanation } : {}),
    };
  }
  return { review: analysis.questions.map(toReviewItem), grades };
}
