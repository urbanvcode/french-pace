// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Official tables applied to a score: pure lookups over the 13.1 data.
import {
  cefrFromScore,
  cefrTables,
  currentFormat,
  nclcFromScore,
  nclcTables,
  scoreMaximum,
  type Competency,
  type ExamName,
} from "../formats";
import type { EstimateBasis } from "./types";

export function officialNclc(exam: ExamName, skill: Competency, score: number) {
  if (!Number.isFinite(score) || score < 0 || score > scoreMaximum(exam, skill))
    throw new Error("Score hors échelle.");
  return nclcFromScore(exam, skill, score);
}

export function officialCefr(exam: ExamName, skill: Competency, score: number) {
  return cefrFromScore(exam, skill, score);
}

/** The versions of the data a new estimate is worked out with. */
export function currentBasis(exam: ExamName): EstimateBasis {
  return {
    formatVersion: currentFormat(exam).version,
    nclcTable: nclcTables[exam][0].id,
    cefrTable: cefrTables[exam][0].id,
  };
}
