// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// What an exam attempt stores, and how a stored attempt of any age is read.
//
// Storage stays in PracticeSession, as it always was:
// - competency attempts keep everything in `metaJson`;
// - reading attempts keep their answers in `questionsJson` and the rest in `metaJson`.
// Other code reads those columns (answer-analysis, answer-patterns, the exam pages and history), so
// version 1 keeps those shapes and adds only `stateVersion`. A later version adds a step to `upgrade`.
import type { ExamResult } from "./marking";
import type { LevelEstimate } from "@/lib/exam-scoring";
import type { Letter } from "@/lib/reading-exam";
import type { PracticeTimer } from "../practice-timer";

export const SESSION_STATE_VERSION = 1;

/**
 * Time fields both kinds of attempt share. `timer` (13.3) is practice time kept by the server; an
 * attempt stored before it gets one at its next request, so it stays version 1 (an added field).
 * `activePracticeSeconds` is the browser's count from before 13.3, read once to fill `timer`.
 */
export type SessionClock = {
  mode: "practice" | "simulation";
  startedAt: number;
  activePracticeSeconds?: number;
  timer?: PracticeTimer;
  completedDurationSeconds?: number;
  deadlineAt: number | null;
};

export type Turn = {
  role: "candidate" | "examiner";
  text: string;
  audioUrl?: string;
  at: number;
};

export type ExpressionEvaluation = {
  tasks: {
    id: string;
    cefr: string;
    criteria: {
      /** Since M.2, written tasks: the fixed criterion this is, so labels never drift between reads. */
      key?: string;
      label: string;
      band: string;
      feedback: string;
      evidence: string;
    }[];
    summary: string;
    /** Since M.2, written tasks only: the one writing judgement's corrections, next steps and head. */
    corrections?: {
      original: string;
      corrected: string;
      explanation: string;
      kind: "error" | "suggestion";
      category?: string;
      span?: { start: number; end: number };
    }[];
    nextSteps?: string[];
    judgement?: {
      judgementVersion: string;
      onTopic: { verdict: string; reason: string };
      languageLevel: { cefr: string; evidence: string };
      level: string;
      offTopicNote: string | null;
      droppedQuotes: number;
    };
  }[];
  audioAssessed: boolean;
};

export type AttemptResult = {
  score: number;
  total: number;
  unanswered: number;
  estimate: LevelEstimate;
  breakdown: Record<string, { correct: number; total: number }>;
  corrections: {
    id: string;
    answer: number;
    evidence: string;
    explanation: string;
    distractors: string[];
  }[];
};

/** A listening, writing or speaking attempt. Absent `stateVersion`: stored before versions existed. */
export type AttemptState = SessionClock & {
  stateVersion?: number;
  index: number;
  phase:
    | "ready"
    | "preview"
    | "audio"
    | "response"
    | "prep"
    | "speaking"
    | "writing"
    | "finished";
  phaseDeadline: number | null;
  consumed: string[];
  interrupted: boolean;
  serviceWaitMs?: number;
  flags: string[];
  drafts: Record<string, string>;
  answers: Record<string, number>;
  turns: Record<string, Turn[]>;
  recordings: Record<
    string,
    {
      url: string;
      transcript: string;
      status: "pending" | "ready" | "failed";
    }[]
  >;
  result?: AttemptResult;
  evaluation?: ExpressionEvaluation;
  /** Since 13.6: written tasks already marked while the others wait or failed. A retry marks only
   * what's missing. Gone once the whole evaluation is stored. */
  evaluationProgress?: { tasks: ExpressionEvaluation["tasks"] };
};

/** A reading attempt, without its answers, which have their own column. */
export type AttemptMeta = SessionClock & {
  stateVersion?: number;
  index: number;
  flags: string[];
  quizAttemptId?: string;
  result?: ExamResult;
};
export type ExamAnswers = Record<string, Letter>;

function parseStored(raw: string | null): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(raw ?? "null");
  } catch {
    value = null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Cette tentative est illisible.");
  const version = (value as { stateVersion?: unknown }).stateVersion;
  if (version !== undefined && (!Number.isInteger(version) || (version as number) < 1))
    throw new Error("Cette tentative est illisible.");
  // Refused rather than guessed at: a write from here would drop what a newer version stored.
  if (typeof version === "number" && version > SESSION_STATE_VERSION)
    throw new Error(
      "Cette tentative vient d'une version plus récente de l'application.",
    );
  return value as Record<string, unknown>;
}

/** Reads a stored competency attempt of any version. The result is only saved if the attempt changes. */
export function readAttemptState(raw: string | null): AttemptState {
  return {
    consumed: [],
    interrupted: false,
    flags: [],
    drafts: {},
    answers: {},
    turns: {},
    recordings: {},
    ...parseStored(raw),
    stateVersion: SESSION_STATE_VERSION,
  } as unknown as AttemptState;
}

/** Reads a stored reading attempt of any version. The result is only saved if the attempt changes. */
export function readAttemptMeta(raw: string | null): AttemptMeta {
  return {
    flags: [],
    index: 0,
    ...parseStored(raw),
    stateVersion: SESSION_STATE_VERSION,
  } as unknown as AttemptMeta;
}

export function readAnswers(raw: string | null): ExamAnswers {
  try {
    return JSON.parse(raw ?? "{}");
  } catch {
    throw new Error("Cette tentative est illisible.");
  }
}
