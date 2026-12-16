// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Versioned TCF and TEF facts as data: sections, counts, timing, task types and score tables, each
// with its source and check date. Screens and generators read these instead of keeping their own.
// Not official scoring: 13.4 owns the practice estimates built on top of these tables.
import { tcfCanadaFormat, tcfCefrTable, tcfNclcTable } from "./tcf-canada";
import {
  tefCanadaFormat,
  tefCefrTable,
  tefNclcTable,
  tefNclcTable2019,
} from "./tef-canada";
import type {
  CefrTable,
  Competency,
  ExamFormat,
  ExamName,
  NclcTable,
} from "./types";

export * from "./types";
export { openQuestions } from "./open-questions";
export { sources } from "./sources";

/** Every version kept, newest first per exam. */
export const examFormats: Record<ExamName, readonly ExamFormat[]> = {
  tcf: [tcfCanadaFormat],
  tef: [tefCanadaFormat],
};
export const nclcTables: Record<ExamName, readonly NclcTable[]> = {
  tcf: [tcfNclcTable],
  tef: [tefNclcTable, tefNclcTable2019],
};
export const cefrTables: Record<ExamName, readonly CefrTable[]> = {
  tcf: [tcfCefrTable],
  tef: [tefCefrTable],
};

export function currentFormat(exam: ExamName): ExamFormat {
  return examFormats[exam][0];
}

/** Top of the scale for a score: 699 or 20. */
export function scoreMaximum(exam: ExamName, skill: Competency): number {
  return currentFormat(exam).scoreMaximum[skill];
}

export function nclcFromScore(
  exam: ExamName,
  skill: Competency,
  score: number,
  table: NclcTable = nclcTables[exam][0],
): string {
  const bounds = table.lowerBounds[skill];
  let index = -1;
  bounds.forEach((min, i) => {
    if (score >= min) index = i;
  });
  if (index < 0) return `<${table.firstLevel}`;
  const level = String(table.firstLevel + index);
  return table.topLevelIsOpen && index === bounds.length - 1
    ? `${level}+`
    : level;
}

export function cefrFromScore(
  exam: ExamName,
  skill: Competency,
  score: number,
  table: CefrTable = cefrTables[exam][0],
): string {
  let level = "<A1";
  for (const band of table.bands[skill]) if (score >= band.from) level = band.level;
  return level;
}
