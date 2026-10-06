import { z } from "zod";
const planStepSchema = z.object({
  title: z.string().min(2).max(120),
  purpose: z.string().min(2).max(500),
  guidance: z.string().min(2).max(800),
  example: z.string().max(800).default(""),
  connectors: z.array(z.string().min(1).max(80)).max(6).default([]),
});
const modelAnalysisSchema = z.object({
  sections: z
    .array(
      z.object({
        label: z.string().min(2).max(100),
        purpose: z.string().min(2).max(500),
        excerpt: z.string().max(800).default(""),
      }),
    )
    .max(8)
    .default([]),
  connectors: z
    .array(
      z.object({
        term: z.string().min(1).max(80),
        role: z.string().min(2).max(300),
      }),
    )
    .max(10)
    .default([]),
  languageChoices: z.array(z.string().min(2).max(400)).max(8).default([]),
  importantWords: z
    .array(
      z.object({
        term: z.string().min(1).max(80),
        reason: z.string().min(2).max(300),
      }),
    )
    .max(10)
    .default([]),
});
export const assistResultSchema = z.object({
  title: z.string().min(2).max(120),
  content: z.string().min(20).max(12000),
  tips: z.array(z.string().min(2).max(400)).max(6).default([]),
  plan: z.array(planStepSchema).max(8).default([]),
  analysis: modelAnalysisSchema.default({
    sections: [],
    connectors: [],
    languageChoices: [],
    importantWords: [],
  }),
});

export type AssistContent = z.infer<typeof assistResultSchema>;
export type AssistAction = "ideas" | "outline" | "model_answer";
export type AssistVersion = {
  id: string;
  action: AssistAction;
  provider: string;
  sourceText: string;
  createdAt: string;
  result: AssistContent;
};
