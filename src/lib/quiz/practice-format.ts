// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { normalizePracticeFormat, selectedPracticeFormats } from "@/lib/interactive-practice";

/**
 * Whether a Révision format is plain choice questions. Only those can be written by the questions
 * stage and checks today (6.8): its kinds are choice, order and classify, so the formats that need
 * tiles, pairs, gaps or a typed answer stay on the old generator. "Formats variés" (`mixed`) is one
 * of those, because it asks for the interactive formats.
 */
export function isPracticeChoiceFormat(format?: string) {
  const selected = selectedPracticeFormats(format || "mixed").map(normalizePracticeFormat);
  return selected.length === 1 && selected[0] === "choice";
}
