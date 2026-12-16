// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Shapes for practice scoring. Data only: pure, no server imports, safe in client screens.
import type {
  Competency,
  Comprehension,
  ExamName,
  Expression,
} from "../formats";

export type { Competency, Comprehension, ExamName, Expression };

/** A question as scoring sees it: the level the app wrote it at, and whether it was answered right. */
export type ScoredItem = {
  level: string;
  correct: boolean;
  /** The question group it belongs to, when the caller knows it (a part label or type). */
  part?: string;
};

/** Why no level is given. Machine-readable, so a screen or a test needn't match on the sentence. */
export type InsufficientReason =
  | "withheld" // the caller says the evidence is not enough (not a full series, interrupted, no audio…)
  | "too-few-questions"
  | "too-few-levels"
  | "unknown-difficulty"
  | "no-tasks"
  | "unknown-band";

export type LevelTally = { level: string; correct: number; total: number };
export type PartTally = { part: string; correct: number; total: number };

/**
 * What the estimate rests on. Counts only, no percentage, no verdict: a level with a handful of
 * questions says little, and the caller shows "4/6", not a rate that looks measured.
 */
export type EstimateBreakdown = {
  /** Comprehension: right and total per question level, in A1 to C2 order, levels with no question left out. */
  byLevel?: LevelTally[];
  /** Comprehension: right and total per question group, in first-seen order, when the items name one. */
  byPart?: PartTally[];
  /** Expression: the level the AI gave each task, in task order. */
  byTask?: { task: number; level: string }[];
};

/** Which versions of the data an estimate was worked out with. Stored on new attempts only. */
export type EstimateBasis = {
  formatVersion: string;
  nclcTable: string;
  cefrTable: string;
};

export type LevelEstimate = {
  status: "provisional" | "insufficient";
  cefr: string;
  nclc: string;
  scoreRange: [number, number] | null;
  centralScore?: number;
  scale: string;
  explanation: string;
  /** The scoring version that produced this. Stored with the attempt; an old attempt keeps its own. */
  version: string;
  /** Added in practice-ability-v3. Old attempts don't have these. */
  reason?: InsufficientReason;
  /** NCLC at each end of `scoreRange`, so the spread of the estimate can be shown, not only its centre. */
  nclcRange?: [string, string];
  basis?: EstimateBasis;
  breakdown?: EstimateBreakdown;
};

export type ScoreInput =
  | {
      kind: "comprehension";
      exam: ExamName;
      skill: Comprehension;
      items: ScoredItem[];
      /** False when the series wasn't complete and uninterrupted: no level is then given. */
      eligible: boolean;
    }
  | {
      kind: "expression";
      exam: ExamName;
      skill: Expression;
      /** The CEFR level the evaluation gave each task. */
      bands: string[];
      eligible: boolean;
    }
  | {
      kind: "withheld";
      exam: ExamName;
      skill: Competency;
      /** Why, as the learner will read it. */
      explanation: string;
    };
