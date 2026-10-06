import { z } from "zod";
import { parseJson } from "../schemas";
import { generate, type Provider } from "./client";

const activity = z.object({
  skill: z.enum(["listening", "reading", "grammar", "vocabulary", "writing", "speaking"]),
  title: z.string().trim().min(8),
  guidance: z.string().trim().min(60),
  deliverable: z.string().trim().min(20),
  focusItems: z.array(z.string().trim().min(2)).optional(),
  steps: z.array(z.string().trim().min(10)).min(3).max(4),
}).passthrough().superRefine((value, ctx) => {
  if (value.skill === "vocabulary" && (value.focusItems?.length || 0) < 6)
    ctx.addIssue({ code: "custom", path: ["focusItems"], message: "Listez au moins six mots ou expressions précis à apprendre." });
  if (["writing", "speaking"].includes(value.skill) && value.guidance.length < 120)
    ctx.addIssue({ code: "custom", path: ["guidance"], message: "Donnez une situation complète : rôle, destinataire, sujet et contenu demandé." });
});

export const scheduleContentSchema = z.object({
  days: z.array(z.object({
    dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    isRestDay: z.boolean(),
    activities: z.array(activity),
  }).passthrough().superRefine((day, ctx) => {
    const groups = [["listening", "reading"], ["grammar", "vocabulary"], ["writing", "speaking"]];
    if (!day.isRestDay && (day.activities.length !== 3 || day.activities.some((item, i) => !groups[i]?.includes(item.skill))))
      ctx.addIssue({ code: "custom", path: ["activities"], message: "Fournissez trois blocs : compréhension, structure, production." });
  })).min(1),
  curriculum: z.array(z.object({
    week: z.number().int().positive(), theme: z.string().min(5),
    vocabulary: z.array(z.string().min(2)).min(6), grammarTopicId: z.string().min(2),
    inputTopics: z.array(z.string().min(10)).min(2),
    writingPrompts: z.array(z.string().min(100)).min(2),
    speakingPrompts: z.array(z.string().min(100)).min(2),
  })).min(1),
}).passthrough();

export async function generateScheduleContent(provider: Provider, prompt: string, weeks: number) {
  let request = prompt;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await generate(provider, request);
    try {
      const content = scheduleContentSchema.parse(parseJson(raw));
      const covered = new Set(content.curriculum.map((week) => week.week));
      if (Array.from({ length: weeks }, (_, i) => i + 1).some((week) => !covered.has(week)))
        throw new Error("Le programme doit couvrir chaque semaine jusqu’à l’échéance.");
      return content;
    } catch (error) {
      if (attempt) throw new Error("Les consignes générées restent incomplètes. Aucun programme n’a été remplacé. Réessayez la génération.");
      const details = error instanceof z.ZodError ? error.issues.slice(0, 8).map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n") : String(error);
      request = `${prompt}\nLa première proposition est incomplète. Produisez un nouvel objet JSON complet qui corrige ces points :\n${details}`;
    }
  }
  throw new Error("Programme indisponible.");
}
