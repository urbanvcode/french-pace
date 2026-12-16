// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Optional exercise data; free writing leaves this unset. */
export type WritingActivityContext = {
  title?: string;
  instructions?: string;
  focusItems?: string[];
};

const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function activitySignals(activity?: WritingActivityContext) {
  const text = fold(
    [
      activity?.title,
      activity?.instructions,
      ...(activity?.focusItems || []),
    ].join(" "),
  );
  // Mixed-tense assignments should leave the choice to the writer's current sentence.
  const tenses = [
    [/\bimparfait\b/, "imparfait"],
    [/\bfutur(?: simple)?\b/, "futur"],
    [/\bpresent\b/, "présent"],
  ] as const;
  const matched = tenses.filter(([pattern]) => pattern.test(text));
  const compoundPast = /\bpasse compose\b/.test(text);
  return {
    text,
    conditional:
      /\bconditionnel\b/.test(text) &&
      matched.every(([, tense]) => tense === "présent") &&
      !compoundPast,
    tense: matched.length === 1 && !compoundPast ? matched[0][1] : undefined,
    formal:
      /\b(?:formel|formelle|professionnel|professionnelle|lettre de motivation|courrier administratif)\b/.test(
        text,
      ),
  };
}

/** A small relevance boost, never enough to override the local grammatical frame. */
export function activityWordBoost(
  text: string,
  activity?: WritingActivityContext,
) {
  const words = new Set(fold(text).match(/[a-z]+/g) || []);
  return activity?.focusItems?.some((item) =>
    (fold(item).match(/[a-z]+/g) || []).some(
      (word) => word.length > 3 && words.has(word),
    ),
  )
    ? 12
    : 0;
}
