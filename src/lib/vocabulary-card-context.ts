// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { normalizeWord } from "./vocabulary";
import { addVocabularyThemeTags } from "./vocabulary-themes";

/** What a card keeps from where the learner met the word: tags and themes. */
export function addLearningContext<
  T extends { tags: string[]; examples: { french: string; english: string }[] },
>(
  details: T,
  contextSentence?: string,
  contextSentenceEnglish?: string,
  tags: string[] = [],
) {
  const examples = details.examples;
  return addVocabularyThemeTags(
    {
      ...details,
      tags: Array.from(new Set([...details.tags, ...tags].filter(Boolean))),
      examples,
    },
    [contextSentence || "", contextSentenceEnglish || ""],
  );
}

/** Remembers the form the learner typed, so it finds the card next time. */
export function withLookupForm<T extends { french: string }>(
  details: T,
  form: string,
) {
  if (normalizeWord(details.french) === normalizeWord(form)) return details;
  const current = (details as T & { lookupForms?: unknown }).lookupForms;
  const lookupForms = Array.isArray(current)
    ? current.filter((item): item is string => typeof item === "string")
    : [];
  if (lookupForms.some((item) => normalizeWord(item) === normalizeWord(form)))
    return details;
  return { ...details, lookupForms: [...lookupForms, form.trim()] };
}
