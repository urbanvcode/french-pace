// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

/**
 * One question model for every practice surface. Nothing in the app reads it
 * yet: the adapters only translate stored questions to and from it.
 *
 * The schema describes the data, not its quality. Stored questions are often
 * incomplete (no evidence, no per-option rationale), so authoring rules such as
 * "evidence is required" belong to the unified checks, not here. For the same
 * reason nothing here trims or transforms: a stored question must survive a
 * round trip unchanged.
 */
export const quizItemVersion = 1 as const;

const promptSchema = z.object({
  text: z.string(),
  textEnglish: z.string().optional(),
  instruction: z.string().optional(),
  /** The sentence or passage the question works on, shown apart from the consigne. */
  sourceText: z.string().optional(),
  /** The exact wrong passage to highlight in an error-spotting question. */
  errorSpan: z.string().optional(),
  /** The part of a multi-part activity this question belongs to. */
  section: z.string().optional(),
  language: z.enum(["fr", "en"]).optional(),
});

const rationaleSchema = z.object({
  whyCorrect: z.string(),
  whyCorrectEnglish: z.string().optional(),
  /** Why a given answer is right or wrong; `answer` is the exact answer text. */
  perOption: z.array(
    z.object({
      answer: z.string(),
      why: z.string(),
      whyEnglish: z.string().optional(),
    }),
  ),
  evidence: z.array(
    z.object({
      quote: z.string().optional(),
      turnIndex: z.number().optional(),
      sourceId: z.string().optional(),
      reasoning: z.string().optional(),
      /** Set when the evidence backs one sortable item rather than the question. */
      itemId: z.string().optional(),
    }),
  ),
});

const targetsSchema = z.object({
  objective: z.string().optional(),
  grammar: z.array(z.string()).optional(),
  /** The grammar task, such as `dialogue_completion`; never changes the kind. */
  questionType: z.string().optional(),
  /** Exam skill such as `main_idea`, or a listening objective such as `chronology`. */
  skill: z.string().optional(),
  level: z.string().optional(),
  levelReason: z.string().optional(),
});

/**
 * Stored fields the model has no slot for, kept verbatim so a stored question
 * can be written back unchanged. `from` also tells output what shape to restore.
 * A brand-new item has no `source`.
 */
const sourceSchema = z.object({
  from: z.enum([
    "activity",
    "quizQuestion",
    "readingExam",
    "competencyExam",
  ]),
  unitId: z.string().optional(),
  fields: z.record(z.string(), z.unknown()),
});

const shared = {
  v: z.literal(quizItemVersion),
  id: z.string().min(1),
  prompt: promptSchema,
  rationale: rationaleSchema,
  targets: targetsSchema,
  source: sourceSchema.optional(),
};

const sortableItem = z.object({ id: z.string(), text: z.string() });

const choiceItem = z.object({
  ...shared,
  kind: z.literal("choice"),
  options: z.array(z.string()).min(2),
  optionsEnglish: z.array(z.string()).optional(),
  correctIndex: z.number().int().min(0),
});
const orderItem = z.object({
  ...shared,
  kind: z.literal("order"),
  items: z.array(sortableItem).min(2),
  correctOrder: z.array(z.string()).min(2),
});
const matchItem = z.object({
  ...shared,
  kind: z.literal("match"),
  pairs: z.array(z.object({ left: z.string(), right: z.string() })).min(2),
  leftLanguage: z.enum(["fr", "en"]).optional(),
  rightLanguage: z.enum(["fr", "en"]).optional(),
});
const classifyItem = z.object({
  ...shared,
  kind: z.literal("classify"),
  items: z.array(sortableItem).min(2),
  categories: z.array(z.object({ id: z.string(), label: z.string() })).min(2),
  correctCategories: z.record(z.string(), z.string()),
});
const gapTextItem = z.object({
  ...shared,
  kind: z.literal("gapText"),
  turns: z
    .array(
      z.object({
        speaker: z.enum(["A", "B"]),
        french: z.string(),
        english: z.string(),
      }),
    )
    .min(1),
  gaps: z
    .array(
      z.object({
        id: z.string(),
        options: z.array(z.string()).min(2),
        correctIndex: z.number().int().min(0),
      }),
    )
    .min(1),
  speakerNames: z.object({ A: z.string(), B: z.string() }).optional(),
  layout: z.enum(["conversation", "message", "text"]).optional(),
  title: z.string().optional(),
});
const buildItem = z.object({
  ...shared,
  kind: z.literal("build"),
  tokens: z.array(z.string()).min(2),
  answer: z.string().min(1),
  acceptedAnswers: z.array(z.string()).optional(),
  audioText: z.string().optional(),
});
const repeatItem = z.object({
  ...shared,
  kind: z.literal("repeat"),
  audioText: z.string().min(1),
});
/**
 * An old typed question, kept for display and for AI grading of past rows only.
 * `source` is required, so only a stored question can become one: generated
 * practice has no typed answers.
 */
const legacyTypedItem = z.object({
  ...shared,
  kind: z.literal("legacyTyped"),
  expectedAnswer: z.string().optional(),
  acceptedAnswers: z.array(z.string()).optional(),
  source: sourceSchema,
});

export const quizItemSchema = z.discriminatedUnion("kind", [
  choiceItem,
  orderItem,
  matchItem,
  classifyItem,
  gapTextItem,
  buildItem,
  repeatItem,
  legacyTypedItem,
]);
export type QuizItem = z.infer<typeof quizItemSchema>;
export type QuizItemKind = QuizItem["kind"];
export type QuizItemOf<K extends QuizItemKind> = Extract<QuizItem, { kind: K }>;

/** The union without the display-only legacy kind: what new content may use. */
export const clickQuizItemKinds = [
  "choice",
  "order",
  "match",
  "classify",
  "gapText",
  "build",
  "repeat",
] as const satisfies readonly QuizItemKind[];
