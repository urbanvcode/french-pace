// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Shapes for the exam format data. Data only: no server imports, so client screens can use it too.

export type ExamName = "tcf" | "tef";
export type Competency = "reading" | "listening" | "writing" | "speaking";
export type Comprehension = Extract<Competency, "reading" | "listening">;
export type Expression = Extract<Competency, "writing" | "speaking">;

export type SourceId =
  | "ircc-language-test"
  | "ircc-pgwp-language"
  | "ircc-express-entry"
  | "fei-tcf-canada"
  | "fei-tcf-grid"
  | "fei-tcf-results"
  | "fei-tcf-evaluation"
  | "fei-tcf-examples"
  | "francecompetences-rs6460"
  | "francecompetences-rs6643"
  | "cci-tef-canada"
  | "cci-tef-results"
  | "cci-tef-nclc"
  | "cci-tef-cecr"
  | "cci-tef-samples-reading"
  | "cci-tef-samples-listening"
  | "cci-tef-samples-writing"
  | "cci-tef-samples-speaking";

export type Source = {
  publisher: string;
  title: string;
  url: string;
  /** The date the publisher shows on the page or in the file path, when it shows one. */
  publishedDate: string | null;
  /** The day this source was read for the values that cite it. */
  checkedOn: string;
};

export type OpenQuestionId =
  | "tcf-listening-split"
  | "tcf-reading-split"
  | "tcf-reply-times"
  | "tef-listening-split"
  | "tef-listening-21-30"
  | "level-spread"
  | "express-entry-tef-column"
  | "unconfirmed-format-news";

export type OpenQuestion = {
  id: OpenQuestionId;
  /** What isn't settled, in plain words. */
  finding: string;
  /** What the app does today. Nothing here was guessed into a new value. */
  today: string;
  /** What would settle it. */
  needs: string;
};

/**
 * How a value was checked.
 * - confirmed: an official source states it.
 * - conflict: official sources disagree with the app, or with each other; the app's value stays until settled.
 * - unconfirmed: no official source read so far states it.
 * - app-choice: not an exam fact at all, a choice the app makes for practice.
 */
export type Check =
  | { status: "confirmed"; sources: SourceId[] }
  | { status: "conflict"; sources: SourceId[]; question: OpenQuestionId }
  | { status: "unconfirmed"; sources: SourceId[]; question: OpenQuestionId }
  | { status: "app-choice"; sources: SourceId[]; question?: OpenQuestionId };

/** One group of questions in order, numbered from 1 across the section. */
export type ComprehensionPart = {
  type: string;
  label: string;
  firstQuestion: number;
  lastQuestion: number;
  /** Questions that share one document or recording. */
  questionsPerUnit: number;
  /** Seconds to read before a recording, and to answer after it. Listening only. */
  previewSeconds?: number;
  responseSeconds?: number;
  /** How the choices reach the learner. Listening only. */
  presentation?: "written" | "spoken" | "visual";
  check: Check;
};

export type ComprehensionSection = {
  kind: "comprehension";
  questionCount: number;
  durationSeconds: number;
  choicesPerQuestion: number;
  /** How many times a recording plays. Listening only. */
  audioPlays?: number;
  parts: ComprehensionPart[];
  check: Check;
};

export type ExpressionTask = {
  /** The id the app's stored plans use. */
  id: string;
  label: string;
  /** What the task asks, kept short. */
  taskType: string;
  /** Speaking or writing time of this task; 0 when the exam sets no time per task. */
  seconds: number;
  prepSeconds: number;
  minWords: number | null;
  maxWords: number | null;
  /** Documents the task supplies. */
  documents: number;
  check: Check;
};

export type ExpressionSection = {
  kind: "expression";
  durationSeconds: number;
  tasks: ExpressionTask[];
  check: Check;
};

/** A shorter series the app offers. Not part of either exam. */
export type ShortSeries = {
  questionCount: number;
  durationSeconds: number;
  check: Check;
};

export type ExamFormat = {
  exam: ExamName;
  product: string;
  /** Bump when a value changes; older versions stay, so old attempts can be read against theirs. */
  version: string;
  checkedOn: string;
  reading: ComprehensionSection;
  listening: ComprehensionSection;
  writing: ExpressionSection;
  speaking: ExpressionSection;
  listeningShortSeries: ShortSeries;
  /** Scale of each score, for example 699 or 20. */
  scoreMaximum: Record<Competency, number>;
  /** Total stated by the exam's owner, when it states one. */
  statedTotalMinutes: number | null;
  scoreTables: string;
  check: Check;
};

export type NclcTable = {
  id: string;
  exam: ExamName;
  /** Inclusive first test date this table applies to; null means no stated start. */
  appliesFrom: string | null;
  /** Inclusive last test date; null means it still applies. */
  appliesTo: string | null;
  /** The level the first lower bound gives. */
  firstLevel: number;
  /** Ascending lower bounds, one per level from firstLevel. */
  lowerBounds: Record<Competency, readonly number[]>;
  /** The top row is "and above", shown as for example 10+. */
  topLevelIsOpen: boolean;
  check: Check;
};

export type CefrBand = { level: string; from: number; check: Check };

export type CefrTable = {
  id: string;
  exam: ExamName;
  /** Ascending bands. A score under the first band is below A1. */
  bands: Record<Competency, readonly CefrBand[]>;
};
