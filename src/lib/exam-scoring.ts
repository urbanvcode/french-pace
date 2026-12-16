// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Compatibility face of `src/lib/exams/scoring/`, which holds the scoring: pure, versioned, and
// reading the tables in `src/lib/exams/formats/`. New code calls `scoreExam` there. The functions
// below keep the names and shapes older callers use, and each one goes through `scoreExam`.
import { sources, type Competency, type ExamName } from "./exams/formats";
import {
  scoreExam,
  type Comprehension,
  type Expression,
  type LevelEstimate,
  type ScoredItem,
} from "./exams/scoring";

export type { Competency, ExamName, LevelEstimate };
export {
  displayEstimate,
  scoreExam,
  officialCefr,
  officialNclc,
  scoringVersion,
  levels,
} from "./exams/scoring";
export const competencyLabels: Record<Competency, string> = {
  reading: "Compréhension écrite",
  listening: "Compréhension orale",
  writing: "Expression écrite",
  speaking: "Expression orale",
};
export const equivalencySource = sources["ircc-language-test"].url;

/** No level, with the reason as the learner reads it. */
export function insufficientEstimate(
  exam: ExamName,
  skill: Competency,
  explanation: string,
): LevelEstimate {
  return scoreExam({ kind: "withheld", exam, skill, explanation });
}
export function estimateComprehension(
  exam: ExamName,
  skill: Comprehension,
  items: ScoredItem[],
  eligible: boolean,
): LevelEstimate {
  return scoreExam({ kind: "comprehension", exam, skill, items, eligible });
}
export function estimateExpression(
  exam: ExamName,
  skill: Expression,
  bands: string[],
  eligible: boolean,
): LevelEstimate {
  return scoreExam({ kind: "expression", exam, skill, bands, eligible });
}
