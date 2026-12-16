// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ExamAttemptRow } from "@/lib/server/exam-overview";

/** Small wording shared by the exams page, its cards and rows (13.9). */
export const examLabel = (exam: string) => `${exam.toUpperCase()} Canada`;

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/** A finished attempt's share: right answers, or tasks handed in for writing and speaking. */
export const attemptShare = (attempt: ExamAttemptRow | null) =>
  attempt && attempt.status === "completed" && attempt.right !== null && attempt.total ? attempt.right / attempt.total : null;

/** The level an attempt was scored with, or what it lacks. */
export const attemptLevel = (attempt: ExamAttemptRow | null) =>
  !attempt ? "—" : attempt.estimate?.status === "provisional" ? attempt.estimate.cefr : "À compléter";

export const attemptNclc = (attempt: ExamAttemptRow | null) => {
  const value = attempt?.estimate?.status === "provisional" ? attempt.estimate.nclc : "";
  return value ? (value === "10+" ? "≥10" : value) : "—";
};

export const modeLabel = (mode: ExamAttemptRow["mode"]) => (mode === "simulation" ? "Simulation" : "Pratique accompagnée");
