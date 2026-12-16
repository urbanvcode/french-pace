// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Practice scoring for TCF Canada and TEF Canada: one entry point, `scoreExam`, over pure,
// versioned functions that read the tables in `../formats`. Every result is an estimate for
// practice, not an official score. A result is stored with its `version`, and an attempt already
// stored is read back with `displayEstimate`, never worked out again.
import { estimateComprehension } from "./comprehension";
import { estimateExpression } from "./expression";
import { insufficient } from "./estimate";
import type { LevelEstimate, ScoreInput } from "./types";

export * from "./types";
export {
  levels,
  isLevel,
  partOfQuestion,
  tallyByLevel,
  tallyByPart,
} from "./breakdown";
export type { Level } from "./breakdown";
export { officialCefr, officialNclc, currentBasis } from "./official";
export {
  minimumLevels,
  minimumQuestions,
  rangeHalfWidth,
  slope,
} from "./comprehension";
export { expressionAnchors, expressionHalfWidth } from "./expression";
export { displayEstimate, type DisplayedEstimate } from "./display";
export {
  isCurrentVersion,
  scoringVersion,
  scoringVersions,
  type ScoringVersion,
} from "./versions";

export function scoreExam(input: ScoreInput): LevelEstimate {
  switch (input.kind) {
    case "comprehension":
      if (input.skill !== "reading" && input.skill !== "listening")
        throw new Error("Compétence de compréhension attendue.");
      return estimateComprehension(
        input.exam,
        input.skill,
        input.items,
        input.eligible,
      );
    case "expression":
      if (input.skill !== "writing" && input.skill !== "speaking")
        throw new Error("Compétence d’expression attendue.");
      return estimateExpression(
        input.exam,
        input.skill,
        input.bands,
        input.eligible,
      );
    case "withheld":
      return insufficient(
        input.exam,
        input.skill,
        input.explanation,
        "withheld",
      );
  }
}
