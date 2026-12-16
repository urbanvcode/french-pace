// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { PracticeQuestion } from "./grammar";

export const QUIZ_GRADING_VERSION = "grammar-strict-v1";
export type QuizAttemptEvent = {
  id: string;
  questionId: string;
  questionRevision: string;
  createdAt: string;
  answer?: number;
  responseText?: string;
  correct: boolean;
  verdict: "correct" | "partial" | "incorrect";
  gradingVersion: string;
  questionSnapshot: PracticeQuestion;
  legacy?: boolean;
};
export async function quizRevision(question: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(question));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export function readQuizMeta(
  value: string | null | undefined,
): Record<string, unknown> & { quizAttempts: QuizAttemptEvent[] } {
  try {
    const parsed = JSON.parse(value || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      return {
        ...parsed,
        quizAttempts: Array.isArray(parsed.quizAttempts)
          ? parsed.quizAttempts
          : [],
      };
  } catch {
    /* Preserve old non-JSON metadata instead of discarding it. */
  }
  return { ...(value ? { legacyMeta: value } : {}), quizAttempts: [] };
}
export function appendQuizAttempt(
  value: string | null | undefined,
  event: QuizAttemptEvent,
  legacy?: QuizAttemptEvent,
) {
  const meta = readQuizMeta(value);
  const events = [...meta.quizAttempts];
  if (legacy && !events.some((e) => e.questionId === event.questionId))
    events.push(legacy);
  events.push(event);
  const sameQuestion = events.filter((e) => e.questionId === event.questionId);
  return {
    metaJson: JSON.stringify({
      ...meta,
      quizAttemptsVersion: 1,
      quizAttempts: events,
    }),
    attemptNumber: sameQuestion.length,
    firstAttemptCorrect: sameQuestion[0].correct,
  };
}
/**
 * The try a repeated answer names, if the log already holds it: the screen's count of earlier tries
 * (`attempt`) picks the stored event, and it is the same try only when it was the same answer to the
 * same question. A screen whose count is behind, sending a different answer, is a new try. Old
 * callers send no count, so nothing is ever repeated for them. A try the old log never held (the
 * `legacy` stand-in) is not stored, so it is never one.
 */
export function repeatedAttempt(
  value: string | null | undefined,
  questionId: string,
  attempt: number | undefined,
  answer: number | undefined,
  responseText: string | undefined,
  questionRevision: string,
) {
  if (attempt === undefined) return undefined;
  const events = readQuizMeta(value).quizAttempts.filter(
    (e) => e.questionId === questionId,
  );
  const event = events[attempt];
  if (
    !event ||
    event.legacy ||
    event.questionRevision !== questionRevision ||
    event.answer !== answer ||
    (event.responseText ?? "") !== (responseText ?? "")
  )
    return undefined;
  return {
    event,
    attemptNumber: attempt + 1,
    firstAttemptCorrect: events[0].correct,
  };
}
