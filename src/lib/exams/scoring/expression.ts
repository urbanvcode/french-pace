// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Practice estimate for writing and speaking. NOT a conversion of any official mark.
//
// The evaluation gives each task a CEFR level. Their mean, with A1 as 0 and C2 as 5, is the
// ability; it is put on the exam's scale by moving between one anchor per level. An anchor is the
// middle of that level's official score band, rounded up (13.4 reads them from the CEFR table in
// the 13.1 data, so a corrected table moves them with it). Every exam task counts the same: no
// source says how the owners weigh the tasks.
import { cefrTables, scoreMaximum } from "../formats";
import { isLevel, levels } from "./breakdown";
import { insufficient, provisional } from "./estimate";
import type { Expression, ExamName, LevelEstimate } from "./types";

/**
 * M.2 (practice-ability-v4): tasks this many bands apart or more widen the range to reach from the lowest
 * task's anchor to the highest's. Re-marking one text moved its level by at most one band in M.2's
 * measure, so a one-band spread can be the marker's own noise and keeps the usual range; two or more
 * is the learner's own unevenness, which a range around the average would hide.
 */
export const disagreementBands = 2;

/** Half-width of the range on each exam's scale. App's choice, not an exam fact. */
export const expressionHalfWidth: Record<ExamName, number> = {
  tcf: 2,
  tef: 70,
};

/**
 * The score each level maps to: the middle of its band, rounded up. On TCF /20 that is
 * 1, 4, 8, 12, 16, 19; on TEF /699 it is 150, 250, 350, 450, 550, 650.
 */
export function expressionAnchors(exam: ExamName, skill: Expression): number[] {
  const bands = cefrTables[exam][0].bands[skill];
  const max = scoreMaximum(exam, skill);
  return levels.map((level, i) => {
    const band = bands.find((b) => b.level === level);
    if (!band) throw new Error(`Pas de bande ${level} pour ${exam} ${skill}.`);
    const next = bands[i + 1];
    const to = next ? next.from - 1 : max;
    return Math.ceil((band.from + to) / 2);
  });
}

export function estimateExpression(
  exam: ExamName,
  skill: Expression,
  bands: string[],
  eligible: boolean,
): LevelEstimate {
  const text =
    "Toutes les tâches et les preuves nécessaires doivent être disponibles.";
  if (!eligible) return insufficient(exam, skill, text, "withheld");
  if (!bands.length) return insufficient(exam, skill, text, "no-tasks");
  if (!bands.every(isLevel))
    return insufficient(exam, skill, text, "unknown-band");
  const ability =
    bands.reduce(
      (sum, b) => sum + levels.indexOf(b as (typeof levels)[number]),
      0,
    ) / bands.length;
  const anchors = expressionAnchors(exam, skill);
  const index = Math.floor(ability),
    fraction = ability - index;
  const centre =
    anchors[index] +
    fraction * (anchors[Math.min(5, index + 1)] - anchors[index]);
  const half = expressionHalfWidth[exam];
  const indices = bands.map((b) =>
    levels.indexOf(b as (typeof levels)[number]),
  );
  const lowest = Math.min(...indices),
    highest = Math.max(...indices);
  const uneven = highest - lowest >= disagreementBands;
  const estimate = provisional(
    exam,
    skill,
    uneven ? Math.min(centre - half, anchors[lowest]) : centre - half,
    uneven ? Math.max(centre + half, anchors[highest]) : centre + half,
    uneven
      ? `Projection indicative de la grille CECR sur l’échelle de cet examen. Vos tâches ne montrent pas le même niveau (de ${levels[lowest]} à ${levels[highest]}) : l’intervalle couvre cet écart. Évaluation IA formative, sans calibration officielle.`
      : "Projection indicative de la grille CECR sur l’échelle de cet examen. Évaluation IA formative, sans calibration officielle.",
    centre,
  );
  estimate.breakdown = {
    byTask: bands.map((level, i) => ({ task: i + 1, level })),
  };
  return estimate;
}
