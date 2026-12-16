// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ReviewItem } from "@/components/quiz-system/results";

/**
 * A review line for a quiz whose key is already in the browser, such as a short lesson quiz that
 * marks its own answers: there is no stored attempt to analyse, so the line is made here, with the
 * same shape the shared results read. A quiz graded on a server sends its lines with the finished
 * attempt instead, and never uses this. It lives outside `quiz-system/`, which holds no key.
 */
export function choiceReviewItem(input: {
  id: string;
  number: number;
  prompt: string;
  instruction?: string | null;
  sourceText?: string | null;
  section?: string | null;
  options: string[];
  /** Undefined when no choice was kept. */
  picked: number | undefined;
  correctIndex: number;
  /** Why the right one is right, shown with the line. */
  why?: string | null;
  /** Why an option is not right, by position. */
  reasons?: (string | null | undefined)[];
  /** Replaces the verdict's own word on the row. */
  verdictWord?: string;
}): ReviewItem {
  const keyMissing = !(input.correctIndex >= 0 && input.correctIndex < input.options.length);
  const picked = input.picked !== undefined && input.picked >= 0 && input.picked < input.options.length ? input.picked : undefined;
  return {
    id: input.id,
    number: input.number,
    prompt: input.prompt,
    instruction: input.instruction ?? null,
    sourceText: input.sourceText ?? null,
    errorRange: null,
    section: input.section ?? null,
    verdict: picked === undefined ? "not_recorded" : picked === input.correctIndex ? "correct" : "incorrect",
    explanation: input.why ?? null,
    comment: null,
    ...(input.verdictWord ? { verdictWord: input.verdictWord } : {}),
    body: {
      kind: "choice",
      keyMissing,
      otherAnswer: null,
      options: input.options.map((text, index) => ({
        text,
        yours: index === picked,
        correct: !keyMissing && index === input.correctIndex,
        reason: input.reasons?.[index]?.trim() || null,
      })),
    },
  };
}
