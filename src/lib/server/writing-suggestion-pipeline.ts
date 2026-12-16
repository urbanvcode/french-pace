// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { activityWordBoost, type WritingActivityContext } from "@/lib/writing/activity-context";
import { suggestionType, type SuggestionTypes } from "@/lib/writing/suggestion-types";
import {
  paragraphContinuations,
  paragraphRelevance,
} from "@/lib/writing/paragraph-suggestions";
import { selectWritingSuggestions } from "@/lib/writing/suggestion-selection";
import { personalWritingContinuations } from "@/lib/server/writing-continuations";
import type { PersonalWritingVocabulary } from "@/lib/writing/personal-vocabulary";
import {
  analyzeFrenchForm,
  frenchTypoCandidates,
  frenchWritingCandidates,
} from "@/lib/french-morphology";
import {
  suggestionKey,
  isCommonCandidate,
  currentWritingPrefix,
  rankWritingSuggestions,
} from "@/lib/writing/suggestions";

export type WritingSuggestionInput = {
  before: string;
  after: string;
  learned: Record<string, number>;
  activity?: WritingActivityContext;
  types: SuggestionTypes;
};
/** The whole suggestion pipeline behind the route, so tests and benchmarks can run it without HTTP or the database. */
export async function computeWritingSuggestions(
  { before, after, learned, activity, types }: WritingSuggestionInput,
  saved: PersonalWritingVocabulary[],
) {
  const prefix = currentWritingPrefix(before);
  const tokens =
    (
      before
        .slice(0, before.length - prefix.length)
        .split(/[.!?;\n]/)
        .pop() || ""
    )
      .match(/[\p{L}\p{M}-]+/gu)
      ?.slice(-14) || [];
  const [exactWords, contextWords] = await Promise.all([
    frenchWritingCandidates(prefix),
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
  // Typo recovery: when the typed letters lead to no common word, look for words one slip away.
  const words =
    prefix.length >= 4 && !exactWords.some((word) => isCommonCandidate(word))
      ? [
          ...exactWords,
          ...(await frenchTypoCandidates(prefix))
            .filter((word) => !exactWords.some((x) => x.form === word.form))
            .map((word) => ({ ...word, approximate: true })),
        ]
      : exactWords;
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
  return suggestions;
}
