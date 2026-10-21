import { activityWordBoost } from "@/lib/writing/activity-context";
import {
  defaultSuggestionTypes,
  suggestionType,
} from "@/lib/writing/suggestion-types";
import {
  paragraphContinuations,
  paragraphRelevance,
} from "@/lib/writing/paragraph-suggestions";
import { selectWritingSuggestions } from "@/lib/writing/suggestion-selection";
import { personalWritingContinuations } from "@/lib/server/writing-continuations";
import { z } from "zod";
import { personalWritingVocabulary } from "@/lib/server/writing-vocabulary";
import { failure, jsonBody } from "@/lib/http";
import {
  analyzeFrenchForm,
  frenchWritingCandidates,
} from "@/lib/french-morphology";
import {
  suggestionKey,
  nearWritingPrefix,
  currentWritingPrefix,
  rankWritingSuggestions,
} from "@/lib/writing/suggestions";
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
    const prefix = currentWritingPrefix(before);
    const tokens =
      (
        before
          .slice(0, before.length - prefix.length)
          .split(/[.!?;\n]/)
          .pop() || ""
      )
        .match(/[\p{L}\p{M}-]+/gu)
        ?.slice(-6) || [];
    const [exactWords, saved, contextWords] = await Promise.all([
      frenchWritingCandidates(prefix),
      personalWritingVocabulary(refreshVocabulary),
      Promise.all(
        tokens.map(async (text) => ({
          text,
          analyses: (await analyzeFrenchForm(text)).map((analysis) => ({
            part: analysis.partOfSpeech,
            features: analysis.features,
            lemma: analysis.lemma,
          })),
        })),
      ),
    ]);
    const words =
      exactWords.length || prefix.length < 4
        ? exactWords
        : (await frenchWritingCandidates(prefix.slice(0, 2)))
            .filter((word) => nearWritingPrefix(prefix, word.form))
            .map((word) => ({ ...word, approximate: true }));
    const ranked = rankWritingSuggestions(
      before,
      after,
      words,
      saved,
      learned,
      contextWords,
      120,
      activity,
    );
    const continuations = await personalWritingContinuations(
      before,
      after,
      saved,
      words,
      contextWords,
      activity,
    );
    for (const item of continuations)
      item.score += Math.max(
        -15,
        Math.min(
          15,
          Object.hasOwn(learned, suggestionKey(item.text))
            ? learned[suggestionKey(item.text)]
            : 0,
        ),
      );
    const candidates = [
      ...ranked,
      ...continuations,
      ...paragraphContinuations(before, after),
    ];
    for (const item of candidates)
      item.score +=
        activityWordBoost(item.text, activity) +
        paragraphRelevance(before, item);
    const suggestions = selectWritingSuggestions(
      candidates.filter(
        (item) => types[suggestionType(item)] && item.score >= 35,
      ),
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
