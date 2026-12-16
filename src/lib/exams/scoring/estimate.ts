// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// The two shapes every estimate takes: no level given, or a level with its range. Pure.
import { scoreMaximum } from "../formats";
import { currentBasis, officialCefr, officialNclc } from "./official";
import { scoringVersion } from "./versions";
import type {
  Competency,
  ExamName,
  InsufficientReason,
  LevelEstimate,
} from "./types";

export function insufficient(
  exam: ExamName,
  skill: Competency,
  explanation: string,
  reason: InsufficientReason,
): LevelEstimate {
  return {
    status: "insufficient",
    cefr: "Estimation insuffisante",
    nclc: "—",
    scoreRange: null,
    scale: `/${scoreMaximum(exam, skill)}`,
    explanation,
    version: scoringVersion,
    reason,
  };
}

/** The central score and range as a finished estimate, with the official labels for the centre. */
export function provisional(
  exam: ExamName,
  skill: Competency,
  low: number,
  high: number,
  explanation: string,
  centre: number,
): LevelEstimate {
  const max = scoreMaximum(exam, skill);
  const range: [number, number] = [
    Math.max(0, Math.floor(low)),
    Math.min(max, Math.ceil(high)),
  ];
  const centralScore = Math.round(Math.max(0, Math.min(max, centre)));
  return {
    status: "provisional",
    cefr: officialCefr(exam, skill, centralScore),
    nclc: officialNclc(exam, skill, centralScore),
    centralScore,
    scoreRange: range,
    nclcRange: [
      officialNclc(exam, skill, range[0]),
      officialNclc(exam, skill, range[1]),
    ],
    scale: `/${max}`,
    explanation,
    version: scoringVersion,
    basis: currentBasis(exam),
  };
}
