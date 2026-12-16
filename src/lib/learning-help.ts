// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { contextHelpSchema } from "./word-context-result";

const text = z.string().trim().min(1);
const example = z.object({ french: text.max(600), english: text.max(600) });
export const learningHelpSchemas = {
  explain: z.object({
    kind: z.literal("explain"),
    explanation: text.max(1800),
    grammar: text.max(700),
    example,
  }),
  examples: z.object({
    kind: z.literal("examples"),
    examples: z
      .array(
        example.extend({
          note: text.max(400),
          focus: text.max(200).optional(),
        }),
      )
      .length(3),
  }),
  simplify: z.object({
    kind: z.literal("simplify"),
    simpleFrench: text.max(5000),
    english: text.max(5000),
    explanation: text.max(1200),
  }),
  grammar: z.object({
    kind: z.literal("grammar"),
    summary: text.max(1200),
    points: z
      .array(z.object({ term: text.max(200), explanation: text.max(900) }))
      .min(1)
      .max(6),
  }),
};
export const learningHelpSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("translate"), translation: text.max(10000) }),
  contextHelpSchema.extend({ kind: z.literal("context") }),
  learningHelpSchemas.explain,
  learningHelpSchemas.examples,
  learningHelpSchemas.simplify,
  learningHelpSchemas.grammar,
]);
export type LearningHelp = z.infer<typeof learningHelpSchema>;
export type LearningHelpAction = LearningHelp["kind"];
export const learningHelpTitles: Record<LearningHelpAction, string> = {
  translate: "Traduction rapide",
  context: "Dans cette phrase",
  explain: "Comprendre ce mot",
  examples: "Exemples en contexte",
  simplify: "Phrase en mots simples",
  grammar: "La grammaire du passage",
};
export const normalizeHelpText = (value: string) =>
  value.normalize("NFC").replace(/\s+/gu, " ").trim();
