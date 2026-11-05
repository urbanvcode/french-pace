import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";
import {
  buildSuggestionsPrompt,
  aiSuggestionsResponseSchema,
  stripEmojis,
  getShuffledSuggestions,
  SuggestionCategory,
  TutorSuggestion,
} from "@/lib/tutorSuggestions";

const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

async function queuedPOST(request: Request) {
  try {
    const body = z
      .object({
        provider: z.enum(providers),
        level: z.enum(CEFR_LEVELS).optional().default("B1"),
        category: z.string().optional().default("all"),
        count: z.number().int().min(1).max(8).optional().default(4),
        recentMessages: z
          .array(
            z.object({
              role: z.enum(["user", "assistant"]),
              text: z.string(),
            }),
          )
          .optional(),
      })
      .parse(await jsonBody(request));

    const validCategory = (
      [
        "all",
        "writing",
        "reading",
        "listening",
        "grammar",
        "vocabulary",
        "exam",
        "career",
      ].includes(body.category)
        ? body.category
        : "all"
    ) as SuggestionCategory;

    // If manual mode, immediately return curated suggestions
    if (body.provider === "manual") {
      const fallback = getShuffledSuggestions(body.count, validCategory);
      return Response.json({ suggestions: fallback, source: "fallback" });
    }

    const prompt = buildSuggestionsPrompt({
      level: body.level,
      category: validCategory,
      count: body.count,
      recentMessages: body.recentMessages,
    });

    try {
      const raw = await generate(body.provider, prompt, { feature: "tutor-suggestions", json: true });
      const parsed = parseJson(raw);
      const validated = aiSuggestionsResponseSchema.parse(parsed);

      const suggestions: TutorSuggestion[] = validated.suggestions.map(
        (item, i) => ({
          id: `ai-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          label: stripEmojis(item.label),
          compactLabel: stripEmojis(item.compactLabel),
          prompt: stripEmojis(item.prompt),
          category: item.category,
          badge: stripEmojis(item.badge),
          isAiGenerated: true,
        }),
      );

      return Response.json({ suggestions, source: "ai" });
    } catch (aiErr) {
      console.warn(
        "AI suggestions generation encountered an issue, falling back to curated pool:",
        aiErr,
      );
      const fallback = getShuffledSuggestions(body.count, validCategory);
      return Response.json({ suggestions: fallback, source: "fallback" });
    }
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Tuteur", queuedPOST);
