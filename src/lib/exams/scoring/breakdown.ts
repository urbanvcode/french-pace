// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Counts behind an estimate. Pure. No percentages and no verdicts: a level with six questions is
// thin evidence, so the numbers go out as "right of total" and the screen decides how to say so.
import { currentFormat } from "../formats";
import type {
  Comprehension,
  ExamName,
  LevelTally,
  PartTally,
  ScoredItem,
} from "./types";

export const levels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type Level = (typeof levels)[number];

export function isLevel(value: string): value is Level {
  return (levels as readonly string[]).includes(value);
}

/** Right and total per question level, A1 to C2; a level with no question isn't listed. */
export function tallyByLevel(items: ScoredItem[]): LevelTally[] {
  return levels
    .map((level) => {
      const own = items.filter((i) => i.level === level);
      return {
        level,
        correct: own.filter((i) => i.correct).length,
        total: own.length,
      };
    })
    .filter((row) => row.total > 0);
}

/** Right and total per named group, in the order each group first appears. */
export function tallyByPart(items: ScoredItem[]): PartTally[] {
  const rows = new Map<string, PartTally>();
  for (const item of items) {
    if (!item.part) continue;
    const row = rows.get(item.part) ?? {
      part: item.part,
      correct: 0,
      total: 0,
    };
    row.total += 1;
    if (item.correct) row.correct += 1;
    rows.set(item.part, row);
  }
  return [...rows.values()];
}

/**
 * The part of the exam's own question numbering a question falls in (counted from 1), by the
 * format data. For a caller that holds a full paper in the exam's order; null when the number is
 * outside the test.
 */
export function partOfQuestion(
  exam: ExamName,
  skill: Comprehension,
  questionNumber: number,
): string | null {
  const part = currentFormat(exam)[skill].parts.find(
    (p) =>
      questionNumber >= p.firstQuestion && questionNumber <= p.lastQuestion,
  );
  return part ? part.label : null;
}
