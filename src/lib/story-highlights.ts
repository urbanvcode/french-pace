// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { lexicalKey, withoutArticle } from "./lexical-match";

/**
 * The phrases a story highlights for the day's words (1.7.20+3). The word as given (« se former »),
 * the word without its article or reflexive pronoun (« un salaire » → « salaire »), and for a verb
 * given bare or reflexive (« postuler », « se former ») its regular one-word forms, so « postulé »
 * and « forme » are found too. Nouns keep their article-free form only, so « le dîner » never
 * looks like a verb. Irregular verbs keep the forms above; a wrong guess only adds a quiet highlight.
 */
const REFLEXIVE = /^(?:se\s+|s')/u;

const ER_ENDINGS = [
  "e", "es", "ent", "ons", "ez", "é", "ée", "és", "ées", "ais", "ait", "aient", "ions", "iez",
  "ai", "as", "a", "èrent", "erai", "eras", "era", "erons", "erez", "eront", "erais", "erait",
  "erions", "eriez", "eraient", "ant",
];
const IR_ENDINGS = [
  "is", "it", "issons", "issez", "issent", "i", "ie", "ies", "issais", "issait", "issaient",
  "issant", "irai", "iras", "ira", "irons", "irez", "iront", "irait", "iraient",
];

export function storyHighlightForms(word: string): string[] {
  const phrase = lexicalKey(word);
  if (!phrase) return [];
  const articleFree = withoutArticle(phrase);
  const noun = articleFree !== phrase;
  const bare = articleFree.replace(REFLEXIVE, "");
  const forms = new Set([phrase, bare]);
  if (!noun && !/\s/.test(bare) && bare.length > 4) {
    if (bare.endsWith("er")) for (const ending of ER_ENDINGS) forms.add(bare.slice(0, -2) + ending);
    else if (bare.endsWith("ir")) for (const ending of IR_ENDINGS) forms.add(bare.slice(0, -2) + ending);
  }
  return [...forms].filter((form) => form.length > 2);
}
