// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  faultCategoryLabels,
  type FaultCategory,
} from "@/lib/writing/judgement";
import type { AnalysisQuestion } from "./answer-analysis";

/**
 * Chunk M.2: a writing result's mistakes as Analyser questions, so Analyser and Mes tendances show them
 * with no screen of their own. Each `kind=error` correction with a category is one wrong « question »
 * whose target is its category. Suggestions aren't mistakes, and a correction saved before M.2 has no
 * category: both stay out, and no category is ever guessed for an old one.
 */
export type CategorisedCorrection = {
  original: string;
  corrected: string;
  explanation: string;
  kind?: string;
  category?: string;
  span?: { start: number; end: number };
};

export const writingTargetPrefix = "writing:";
export const writingTarget = (category: FaultCategory) => ({
  id: `${writingTargetPrefix}${category}`,
  label: faultCategoryLabels[category],
});

const isCategory = (value: unknown): value is FaultCategory =>
  typeof value === "string" && value in faultCategoryLabels;

/** The sentence around a span, and the span inside it, so the mistake is shown in its sentence, not the whole text. */
function sentenceAround(text: string, span: { start: number; end: number }) {
  const before = text.slice(0, span.start);
  const start = Math.max(
    0,
    ...[".", "!", "?", "\n"].map((mark) => before.lastIndexOf(mark) + 1),
  );
  const marks = [".", "!", "?", "\n"]
    .map((mark) => text.indexOf(mark, span.end))
    .filter((at) => at >= 0);
  const end = marks.length ? Math.min(...marks) + 1 : text.length;
  const raw = text.slice(start, end);
  const lead = raw.length - raw.trimStart().length;
  const sentence = raw.trim();
  return {
    sentence,
    range: { start: span.start - start - lead, end: span.end - start - lead },
  };
}

export function writingQuestions(
  corrections: CategorisedCorrection[],
  text: string,
  options: {
    idPrefix?: string;
    section?: string | null;
    firstNumber?: number;
  } = {},
): AnalysisQuestion[] {
  const { idPrefix = "c", section = null, firstNumber = 1 } = options;
  const questions: AnalysisQuestion[] = [];
  corrections.forEach((correction, index) => {
    if (correction.kind !== "error" || !isCategory(correction.category)) return;
    const span =
      correction.span &&
      text.slice(correction.span.start, correction.span.end) ===
        correction.original
        ? correction.span
        : null;
    const around = span ? sentenceAround(text, span) : null;
    questions.push({
      id: `${idPrefix}${index}`,
      number: firstNumber + questions.length,
      prompt: correction.explanation,
      instruction: null,
      sourceText: around?.sentence ?? null,
      errorRange: around?.range ?? null,
      heardText: null,
      section,
      target: writingTarget(correction.category),
      verdict: "incorrect",
      body: {
        kind: "sentence",
        yours: correction.original,
        expected: correction.corrected,
        others: [],
        compared: true,
      },
      explanation: correction.explanation,
      comment: null,
      evidence: [],
      documentIds: [],
    });
  });
  return questions;
}
