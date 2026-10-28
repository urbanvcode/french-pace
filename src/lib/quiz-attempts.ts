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
