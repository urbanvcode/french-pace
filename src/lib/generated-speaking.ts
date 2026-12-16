// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { cefr } from "./schemas";

/**
 * What a speaking lesson stores in `SpeakingPrompt` (`scenario` plus `tipsJson`), as the creator's
 * old path asked a model for it. Moved out of the route so the new path's adapter, the route and
 * the tests share one description: a route file may export nothing but its handlers.
 */
export const replyTagSchema = z.enum([
  "reponse_directe",
  "exemple_concret",
  "opinion_nuancee",
  "question_precise",
  "question_relance",
  "argument",
  "repondre_objection",
  "transition",
  "detail",
  "conclusion",
  "cloture_politesse",
]);

export const generatedSpeakingCoreSchema = z.object({
  title: z.string().trim().min(3),
  scenario: z.string().trim().min(10),
  context: z.string().trim().optional(),
  level: cefr,
  prepMinutes: z.number().int().min(0).max(10).default(1),
  speakMinutes: z.number().min(1).max(10).default(3),
  tips: z.array(z.string().trim()).min(2),
  continuationTopics: z.array(z.string().trim().min(8).max(220)).length(3),
  coachActions: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(52),
        intent: z.string().trim().min(8).max(240),
      }),
    )
    .length(5),
  responseStructure: z
    .array(
      z.object({
        step: z.string().trim().min(2).max(80),
        purpose: z.string().trim().min(8).max(220),
      }),
    )
    .max(5)
    .default([])
    // This is optional coaching metadata. A malformed model outline must not
    // prevent a complete speaking lesson from being saved; the client supplies
    // a task-aware fallback when this field is empty.
    .catch([]),
  tags: z.array(z.string().trim()).default([]),
});

export const generatedOpeningPracticeSchema = z.object({
  openingSuggestions: z
    .array(
      z.object({
        french: z.string().trim().min(20).max(700),
        english: z.string().trim().min(10).max(900).optional(),
        tags: z.array(replyTagSchema).min(1).max(3),
      }),
    )
    .length(3),
  openingLine: z.string().trim().min(20).max(450),
});

export const generatedSpeakingSchema = generatedSpeakingCoreSchema.extend(
  generatedOpeningPracticeSchema.shape,
);

export type GeneratedSpeakingCore = z.infer<typeof generatedSpeakingCoreSchema>;
export type GeneratedOpeningPractice = z.infer<typeof generatedOpeningPracticeSchema>;

/** Minutes of preparation and of speech for each exam task, which the exam fixes and a model doesn't. */
export function speakingTimings(exam: string, task: string): [number, number] {
  return exam === "tcf"
    ? task === "task1"
      ? [0, 2]
      : task === "task2"
        ? [2, 3.5]
        : [0, 4.5]
    : exam === "tef"
      ? [0, task === "sectionA" ? 5 : 10]
      : [1, task === "dialogue" ? 3 : 4];
}

/** The coaching fields of a speaking lesson, as stored in `tipsJson`. */
export const coachPackOf = (result: GeneratedSpeakingCore) => ({
  tips: result.tips,
  continuationTopics: result.continuationTopics,
  coachActions: result.coachActions,
  responseStructure: result.responseStructure,
});
