// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { z } from "zod";
import type { FaultCategory } from "./categories";
import type { JudgementCriterionKey, JudgementReply } from "./schema";
import type { Span } from "./quotes";
import type { JudgementVersion } from "./version";

export type Cefr = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

/** The task a text answers. There is deliberately no target level here: the level is the language's. */
export type JudgementTask = {
  instructions: string;
  documents?: { title: string; body: string }[];
  exam: "tcf" | "tef" | "general";
  /** The exam task id (`task1`, `sectionA`) or the practice prompt type. */
  type: string;
  minWords: number | null;
  maxWords: number | null;
};

/** A screen that asks for more in the same call, such as Activity's mission result. */
export type JudgementExtension<T> = {
  key: string;
  instructions: string;
  schema: z.ZodType<T>;
  /** Checks the extension against the text; throws a plain message for the repair round. */
  check?: (value: T, text: string, final: boolean) => T;
};

export type JudgementInput = {
  text: string;
  task: JudgementTask | null;
};

export type JudgementCorrection = JudgementReply["corrections"][number] & {
  category: FaultCategory;
  span: Span;
};

export type Judgement = {
  judgementVersion: JudgementVersion;
  onTopic: JudgementReply["onTopic"];
  /** The level the language shows, as judged. */
  languageLevel: JudgementReply["level"];
  /** The level shown and stored: the language's, or A1 when the text answers another task. */
  level: Cefr;
  /** Read from the level through the official TCF writing table, never asked of the model. */
  nclc: number;
  criteria: Partial<
    Record<
      JudgementCriterionKey,
      NonNullable<JudgementReply["criteria"]["coherence"]>
    >
  > &
    Pick<
      Required<JudgementReply["criteria"]>,
      "coherence" | "vocabulary" | "accuracy"
    >;
  requirements: JudgementReply["requirements"];
  corrections: JudgementCorrection[];
  connectorAudit: string;
  taskAchievement: string;
  summary: string;
  nextSteps: string[];
  rewrite: string;
  /** The plain line shown when the text doesn't answer its task, or null. */
  offTopicNote: string | null;
  /** Corrections dropped because their quote isn't in the text, after the repair rounds. */
  droppedQuotes: number;
};
