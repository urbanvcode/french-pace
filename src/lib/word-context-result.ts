// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

export const contextHelpSchema = z.object({
  grammar: z.object({
    partOfSpeech: z.string().trim().min(1).max(80),
    canonical: z.string().trim().min(1).max(150),
    label: z.string().trim().max(250),
  }).optional(),
  construction: z.string().trim().min(1).max(250),
  role: z.string().trim().min(1).max(500),
  meaning: z.string().trim().min(1).max(500),
  explanation: z.string().trim().min(1).max(1200),
});
export type WordContextResult = {
  word: string;
  sentence: string;
  help: z.infer<typeof contextHelpSchema>;
};

/** Reconstruct old and new queue results from their saved request and response. */
export function savedWordContextResult(
  path: string,
  request: string,
  response?: string,
): WordContextResult | undefined {
  if (path !== "/api/vocabulary/context" || !response) return;
  try {
    const input = JSON.parse(request);
    const output = JSON.parse(response);
    const help = contextHelpSchema.safeParse(output.help);
    if (
      help.success &&
      typeof input.word === "string" &&
      typeof input.sentence === "string"
    )
      return { word: input.word, sentence: input.sentence, help: help.data };
  } catch {}
}


/** Sentence verification overrides lexical guesses, never the dictionary entry. */
export function verifiedContextForm<T extends { form: string; canonical: string; partOfSpeech: string; label: string; kind: "inflection" | "dérivation" }>(
  form: T | null | undefined,
  help: WordContextResult["help"] | null | undefined,
  surface: string,
): T | null | undefined {
  if (!help) return form;
  let grammar = help.grammar;
  // Previously saved verifications have prose only. Recover only an explicit
  // leading classification, not incidental mentions elsewhere in the explanation.
  if (!grammar && /^adjectif\b/iu.test(help.role.trim())) {
    const agreement = help.role.match(/\b(masculin|féminin)\s+(singulier|pluriel)\b/iu);
    grammar = { partOfSpeech: "adjectif", canonical: surface, label: agreement?.[0] || "" };
  }
  if (!grammar) return form;
  return { ...form, form: surface, ...grammar, kind: "inflection" } as T;
}
