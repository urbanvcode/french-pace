// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type DataMetric = { fr: string; en: string; value: number };
export type DataSectionStats = {
  metrics: DataMetric[];
  progress?: { fr: string; en: string; value: number; total: number };
};
export type DataStatistics = Record<string, DataSectionStats>;
export const examSessionKinds = [
  "reading_exam_set",
  "reading_exam_draft",
  "reading_exam_attempt",
  "competency_exam_set",
  "competency_exam_draft",
  "competency_exam_attempt",
];
export function metric(fr: string, en: string, value: number): DataMetric {
  return { fr, en, value };
}
