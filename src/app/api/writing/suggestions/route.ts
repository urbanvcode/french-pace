// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { defaultSuggestionTypes } from "@/lib/writing/suggestion-types";
import { computeWritingSuggestions } from "@/lib/server/writing-suggestion-pipeline";
import { z } from "zod";
import { personalWritingVocabulary } from "@/lib/server/writing-vocabulary";
import { failure, jsonBody } from "@/lib/http";
export async function POST(request: Request) {
  try {
    const { before, after, learned, refreshVocabulary, activity, types } = z
      .object({
        before: z.string().max(500),
        types: z
          .object({
            word: z.boolean(),
            expression: z.boolean(),
            construction: z.boolean(),
          })
          .default(defaultSuggestionTypes),
        activity: z
          .object({
            title: z.string().max(500).optional(),
            instructions: z.string().max(4000).optional(),
            focusItems: z.array(z.string().max(180)).max(20).optional(),
          })
          .optional(),
        refreshVocabulary: z.boolean().default(false),
        after: z.string().max(80).default(""),
        learned: z
          .record(z.string().max(180), z.number().int().min(-15).max(15))
          .refine((value) => Object.keys(value).length <= 100)
          .default({}),
      })
      .parse(await jsonBody(request));
    if (!Object.values(types).some(Boolean))
      return Response.json(
        { suggestions: [] },
        { headers: { "Cache-Control": "no-store" } },
      );
    const suggestions = await computeWritingSuggestions(
      { before, after, learned, activity, types },
      await personalWritingVocabulary(refreshVocabulary),
    );
    return Response.json(
      {
        suggestions,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
