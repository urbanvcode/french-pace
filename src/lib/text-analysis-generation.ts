// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import {
  bilingual,
  lexicalTokens,
  validateChunk,
  type SourceSentence,
} from "./text-analysis";

const quote = z.object({
  text: z.string().min(1),
  occurrence: z.number().int().nonnegative().default(0),
});
const lexical = z.object({
  lemma: z.string().min(1).max(100),
  meaning: bilingual,
  role: bilingual,
  pronunciationSimple: z.string().min(1).max(120),
  partOfSpeech: z.string().min(1).max(50),
});
/** Models reference supplied token ids and quote text; the app owns all offsets. */
export const generatedChunkSchema = z.object({
  sentences: z
    .array(
      z.object({
        curated: z.literal(true).default(true),
        id: z.string(),
        translation: z.string().min(1),
        meaning: bilingual,
        words: z
          .array(lexical.extend({ tokenIndex: z.number().int().nonnegative() }))
          .max(8),
        features: z
          .array(
            z.object({
              category: z.enum(["grammar", "connectors", "expressions"]),
              title: bilingual,
              explanation: bilingual,
              anchors: z.array(quote).min(1),
              formula: z.string().optional(),
              example: bilingual.optional(),
              vocabulary: lexical.extend({ quote }).optional(),
            }),
          )
          .max(6),
        structure: z
          .array(z.object({ label: bilingual, anchors: z.array(quote).min(1) }))
          .max(4)
          .default([]),
        nuances: z.array(bilingual).max(2),
      }),
    )
    .min(1),
});

export function resolveQuote(source: string, citation: z.infer<typeof quote>) {
  const pattern = citation.text
    .split(/(\s+|['’])/u)
    .map((part) =>
      /^\s+$/u.test(part)
        ? "\\s+"
        : /['’]/u.test(part)
          ? "['’]"
          : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    )
    .join("");
  const matches = [...source.matchAll(new RegExp(pattern, "giu"))];
  const match = matches[citation.occurrence];
  if (!match) throw new Error(`Citation absente du segment : ${citation.text}`);
  return {
    start: match.index!,
    end: match.index! + match[0].length,
    text: match[0],
  };
}
export function decodeGeneratedChunk(
  value: unknown,
  sources: SourceSentence[],
) {
  // Keep imported and manually supplied v1 responses compatible.
  const persisted = value as { sentences?: { words?: { start?: number }[] }[] };
  if (persisted?.sentences?.[0]?.words?.[0]?.start !== undefined)
    return validateChunk(value, sources);
  const parsed = generatedChunkSchema.parse(value);
  const converted = {
    sentences: parsed.sentences.map((row) => {
      const source = sources.find((s) => s.id === row.id);
      if (!source) throw new Error(`Segment inconnu : ${row.id}`);
      const tokens = lexicalTokens(source.text);
      if (new Set(row.words.map((w) => w.tokenIndex)).size !== row.words.length)
        throw new Error(
          `Les mots choisis du paragraphe ${row.id} doivent être distincts.`,
        );
      return {
        ...row,
        words: [...row.words]
          .sort((a, b) => a.tokenIndex - b.tokenIndex)
          .map(({ tokenIndex, ...word }) => {
            if (!tokens[tokenIndex])
              throw new Error(`Token inconnu : ${tokenIndex}`);
            return { ...word, ...tokens[tokenIndex] };
          }),
        features: row.features.map((f) => ({
          ...f,
          anchors: f.anchors.map((a) => resolveQuote(source.text, a)),
          ...(f.vocabulary
            ? {
                vocabulary: {
                  ...f.vocabulary,
                  ...resolveQuote(source.text, f.vocabulary.quote),
                },
              }
            : {}),
        })),
        structure: row.structure.map((part) => ({
          ...part,
          anchors: part.anchors.map((a) => resolveQuote(source.text, a)),
        })),
      };
    }),
  };
  return validateChunk(converted, sources);
}
