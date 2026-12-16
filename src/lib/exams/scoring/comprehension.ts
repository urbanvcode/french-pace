// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Practice estimate for reading and listening. NOT official TCF/TEF item calibration.
//
// Each question is given the middle of its level's score band as its difficulty. A learner of
// ability `theta` answers it right with probability g + (1 - g) / (1 + e^(-1.6 (theta - difficulty))),
// where g = 1 / choices is the guessing floor, so a run of random answers never reads as fluency.
// The ability that makes the learner's answers most likely is found on a grid and put on the
// exam's scale as 100 + 100 theta: a question at a level's midpoint and a learner at that
// midpoint score 62.5% on it. The range is a fixed half-width either side: the model's
// sensitivity, not a confidence interval (13.4's simulation: it holds the true ability about 93%
// of the time when the item levels are exactly right, and says nothing when they aren't).
import { currentFormat } from "../formats";
import { levels, tallyByLevel, tallyByPart } from "./breakdown";
import { insufficient, provisional } from "./estimate";
import type {
  Comprehension,
  ExamName,
  LevelEstimate,
  ScoredItem,
} from "./types";

/** App's choice, not an exam fact: fewer questions than this cannot give a level. */
export const minimumQuestions = 30;
/** App's choice: the questions must reach at least this many of the six levels. */
export const minimumLevels = 5;
/** Steepness of the answer curve, per level. App's choice. */
export const slope = 1.6;
/** Half-width of the range, in points on the 699 scale. App's choice. */
export const rangeHalfWidth = 80;

const insufficientText =
  "Une série complète, diversifiée et sans interruption technique est nécessaire.";

export function estimateComprehension(
  exam: ExamName,
  skill: Comprehension,
  items: ScoredItem[],
  eligible: boolean,
): LevelEstimate {
  if (!eligible) return insufficient(exam, skill, insufficientText, "withheld");
  if (items.length < minimumQuestions)
    return insufficient(exam, skill, insufficientText, "too-few-questions");
  if (new Set(items.map((i) => i.level)).size < minimumLevels)
    return insufficient(exam, skill, insufficientText, "too-few-levels");
  const guess = 1 / currentFormat(exam)[skill].choicesPerQuestion;
  const weighted = items.map((i) => ({
    difficulty: levels.indexOf(i.level as (typeof levels)[number]) + 0.5,
    correct: i.correct,
  }));
  if (weighted.some((i) => i.difficulty < 0))
    return insufficient(
      exam,
      skill,
      "Difficulté des questions non renseignée.",
      "unknown-difficulty",
    );
  let best = 0,
    bestLog = -Infinity;
  for (let theta = -1; theta <= 7; theta += 0.02) {
    const log = weighted.reduce((sum, i) => {
      const p =
        guess + (1 - guess) / (1 + Math.exp(-(theta - i.difficulty) * slope));
      return sum + Math.log(i.correct ? p : 1 - p);
    }, 0);
    if (log > bestLog) {
      best = theta;
      bestLog = log;
    }
  }
  const centre = 100 + Math.max(0, Math.min(5.99, best)) * 100;
  const estimate = provisional(
    exam,
    skill,
    centre - rangeHalfWidth,
    centre + rangeHalfWidth,
    "Repère de pratique basé sur la difficulté des questions et votre profil de réponses. Ce niveau sert à orienter votre entraînement ; il ne constitue pas un résultat officiel TCF ou TEF.",
    centre,
  );
  const byPart = tallyByPart(items);
  estimate.breakdown = {
    byLevel: tallyByLevel(items),
    ...(byPart.length ? { byPart } : {}),
  };
  return estimate;
}
