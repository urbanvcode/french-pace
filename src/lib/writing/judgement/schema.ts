// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { cefr } from "@/lib/schemas";
import { asFaultCategory, faultCategories } from "./categories";

/** The same five criteria, with the same names, on every screen. Task and register need a task. */
export const judgementCriterionKeys = [
  "task",
  "register",
  "coherence",
  "vocabulary",
  "accuracy",
] as const;
export type JudgementCriterionKey = (typeof judgementCriterionKeys)[number];
export const taskCriterionKeys = [
  "task",
  "register",
] as const satisfies readonly JudgementCriterionKey[];

export const judgementCriterionLabels: Record<JudgementCriterionKey, string> = {
  task: "Respect de la consigne",
  register: "Registre et destinataire",
  coherence: "Organisation",
  vocabulary: "Vocabulaire",
  accuracy: "Grammaire et orthographe",
};

const criterion = z.object({
  score: z.number().int().min(0).max(20),
  band: cefr,
  explanation: z.string().trim().min(3),
  evidence: z.string().trim().min(1),
});

export const onTopicVerdicts = [
  "on_topic",
  "partly",
  "off_topic",
  "no_task",
] as const;

/** What the model returns. The core adds the version, the shown level, the NCLC and the spans. */
export const judgementReplySchema = z.object({
  onTopic: z.object({
    verdict: z.enum(onTopicVerdicts),
    reason: z.string().trim().min(3),
  }),
  level: z.object({
    cefr,
    evidence: z.string().trim().min(10),
  }),
  criteria: z.object({
    task: criterion.optional(),
    register: criterion.optional(),
    coherence: criterion,
    vocabulary: criterion,
    accuracy: criterion,
  }),
  requirements: z
    .array(
      z.object({
        requirement: z.string().trim().min(2),
        status: z.enum(["met", "partial", "missing"]),
        evidence: z.string().trim().min(1),
      }),
    )
    .max(15)
    .default([]),
  corrections: z
    .array(
      z.object({
        original: z.string().min(1),
        corrected: z.string().min(1),
        explanation: z.string().trim().min(3),
        kind: z.enum(["error", "suggestion"]),
        // A name outside the list is a weaker signal, not a reason to refuse the whole reply.
        category: z.preprocess(asFaultCategory, z.enum(faultCategories)),
      }),
    )
    .max(100),
  connectorAudit: z.string().trim().min(1),
  taskAchievement: z.string().trim().min(1),
  summary: z.string().trim().min(1),
  nextSteps: z.array(z.string().trim().min(2)).min(1).max(3),
  rewrite: z.string().trim().min(1),
});
export type JudgementReply = z.infer<typeof judgementReplySchema>;
