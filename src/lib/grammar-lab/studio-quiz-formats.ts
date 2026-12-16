// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  unbalancedRequestedFormats,
  type InteractiveQuestion,
} from "../interactive-practice";

/** Mixed grammar practice stays focused on reading/writing the taught rule.
 * Complex audio and multi-turn activities are available by explicit selection.
 */
export function studioQuizAuthoringFormats(format: string, count: number) {
  if (format !== "mixed") return format;
  return [
    "choice",
    "sentence_builder",
    "matching",
  ]
    .slice(0, count)
    .join(",");
}

/** Exact coverage is a user constraint only for explicitly selected formats. */
export function studioQuizMissingFormats(
  questions: InteractiveQuestion[],
  requested: string,
) {
  return unbalancedRequestedFormats(questions, requested);
}
