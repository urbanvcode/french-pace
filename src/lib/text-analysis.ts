// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

export const ANALYSIS_VERSION = "v3";
export const MAX_ANALYSIS_WORDS = 3000;
export const bilingual = z.object({
  fr: z.string().trim().min(1),
  en: z.string().trim().min(1),
});
export type Bilingual = z.infer<typeof bilingual>;
export const anchor = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  text: z.string().min(1),
});
export const lexemeSchema = anchor.extend({
  lemma: z.string().min(1).max(100),
  meaning: bilingual,
  role: bilingual,
  pronunciationSimple: z.string().min(1).max(120),
  partOfSpeech: z.string().min(1).max(50),
});
export type AnalysisLexeme = z.infer<typeof lexemeSchema>;
export const featureSchema = z.object({
  category: z.enum(["grammar", "connectors", "expressions"]),
  title: bilingual,
  explanation: bilingual,
  anchors: z.array(anchor).min(1),
  formula: z.string().optional(),
  example: bilingual.optional(),
  vocabulary: lexemeSchema.optional(),
});
export const sentenceResultSchema = z.object({
  curated: z.boolean().default(false),
  id: z.string(),
  translation: z.string().min(1),
  meaning: bilingual,
  words: z.array(lexemeSchema),
  features: z.array(featureSchema),
  structure: z
    .array(z.object({ label: bilingual, anchors: z.array(anchor).min(1) }))
    .default([]),
  nuances: z.array(bilingual),
});
export const chunkResultSchema = z.object({
  sentences: z.array(sentenceResultSchema).min(1),
});
export const summarySchema = z.object({
  title: z.string().min(1).max(100),
  translation: z.string().min(1),
  meaning: bilingual,
  vocabularyLemmas: z.array(z.string()).max(12).optional(),
});
export type SentenceResult = z.infer<typeof sentenceResultSchema>;
export type SummaryResult = z.infer<typeof summarySchema>;
export type SourceSentence = {
  id: string;
  start: number;
  end: number;
  text: string;
  paragraph: number;
};
export type AnalysisChunk = {
  id: string;
  position: number;
  kind: string;
  sourceJson: string;
  resultJson: string | null;
};
export type AnalysisRecord = {
  id: string;
  title: string;
  source: string;
  provider: string;
  status: string;
  error: string | null;
  vocabularyJobId: string | null;
  createdAt: string;
  chunks: AnalysisChunk[];
  prompt?: string;
};
export const lexicalTokens = (text: string) =>
  [...text.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*/gu)].map(
    (m) => ({ start: m.index!, end: m.index! + m[0].length, text: m[0] }),
  );
export const analysisWordCount = (text: string) => lexicalTokens(text).length;

/** Offsets always refer to the untouched source, including whitespace. */
export function segmentAnalysis(source: string): SourceSentence[] {
  if (
    !source.trim() ||
    source.length > 120000 ||
    analysisWordCount(source) > MAX_ANALYSIS_WORDS
  )
    throw new Error(
      "Collez entre 1 et 3 000 mots (120 000 caractères maximum).",
    );
  const segments: SourceSentence[] = [];
  let paragraph = 0;
  for (const block of source.matchAll(
    /[^\r\n]+(?:\r?\n(?!\s*\r?\n)[^\r\n]+)*/g,
  )) {
    for (const sentence of block[0].matchAll(
      /[^.!?]+(?:[.!?]+[»”"']*|$)|[.!?]+/g,
    )) {
      const raw = sentence[0];
      const leading = raw.length - raw.trimStart().length;
      const text = raw.trim();
      if (!lexicalTokens(text).length) continue;
      const base = block.index! + sentence.index! + leading;
      const tokens = lexicalTokens(text);
      let from = 0;
      while (from < text.length) {
        const remaining = tokens.filter((t) => t.start >= from);
        let end = text.length;
        if (remaining.length > 60) {
          const hardEnd = remaining[60].start;
          const slice = text.slice(from, hardEnd);
          const clause = Math.max(
            slice.lastIndexOf(";"),
            slice.lastIndexOf(","),
            slice.lastIndexOf(":"),
          );
          end = clause > slice.length / 2 ? from + clause + 1 : hardEnd;
        }
        const piece = text.slice(from, end).trimEnd();
        if (lexicalTokens(piece).length)
          segments.push({
            id: `s${segments.length}`,
            start: base + from,
            end: base + from + piece.length,
            text: piece,
            paragraph,
          });
        from = end;
        while (/\s/u.test(text[from] || "") && from < text.length) from++;
      }
    }
    paragraph++;
  }
  return segments;
}
export function analysisChunks(sentences: SourceSentence[]) {
  const chunks: SourceSentence[][] = [];
  let current: SourceSentence[] = [],
    count = 0;
  for (const sentence of sentences) {
    const size = analysisWordCount(sentence.text);
    if (
      current.length &&
      (chunks.length === 0 ||
        count + size > 60 ||
        current[0].paragraph !== sentence.paragraph)
    ) {
      chunks.push(current);
      current = [];
      count = 0;
    }
    current.push(sentence);
    count += size;
  }
  if (current.length) chunks.push(current);
  return chunks;
}
export function validateChunk(value: unknown, sentences: SourceSentence[]) {
  const result = chunkResultSchema.parse(value);
  if (result.sentences.length !== sentences.length)
    throw new Error(
      "Chaque segment source doit être analysé exactement une fois.",
    );
  result.sentences.forEach((row, index) => {
    const source = sentences[index];
    if (row.id !== source.id)
      throw new Error(`Segment manquant ou déplacé : ${source.id}`);
    const check = (a: z.infer<typeof anchor>) => {
      if (a.start >= a.end || source.text.slice(a.start, a.end) !== a.text)
        throw new Error(
          `Citation ou indice incorrect dans ${source.id}: ${a.text}`,
        );
    };
    row.words.forEach(check);
    row.features.flatMap((f) => f.anchors).forEach(check);
    row.structure.flatMap((s) => s.anchors).forEach(check);
    row.features.forEach((f) => {
      if (f.category === "expressions" && !f.vocabulary)
        throw new Error(
          "Chaque expression exige son entrée vocabulary contextuelle.",
        );
      if (f.vocabulary) check(f.vocabulary);
    });
    const expected = lexicalTokens(source.text);
    if (
      !row.curated &&
      (row.words.length !== expected.length ||
        expected.some(
          (t, i) =>
            row.words[i].start !== t.start ||
            row.words[i].end !== t.end ||
            row.words[i].text !== t.text,
        ))
    )
      throw new Error(
        `Tous les mots de ${source.id} doivent être expliqués dans l’ordre, sans omission.`,
      );
  });
  return result;
}

/** Learning units follow authored paragraphs; only unusually long blocks split. */
export function segmentParagraphs(source: string): SourceSentence[] {
  segmentAnalysis(source); // shared limits and empty-text validation
  const units: SourceSentence[] = [];
  let paragraph = 0;
  for (const match of source.matchAll(/\S[\s\S]*?(?=\r?\n\s*\r?\n|$)/g)) {
    const raw = match[0].trimEnd();
    let from = 0;
    while (from < raw.length) {
      const tokens = lexicalTokens(raw.slice(from));
      if (!tokens.length) break;
      let end = raw.length;
      if (tokens.length > 250) {
        const limit = from + tokens[250].start;
        const prefix = raw.slice(from, limit);
        const breaks = [...prefix.matchAll(/[.!?;]\s/g)];
        const last = breaks.at(-1);
        end =
          last && last.index! > prefix.length / 2
            ? from + last.index! + 1
            : limit;
      }
      const text = raw.slice(from, end).trimEnd();
      units.push({
        id: `s${units.length}`,
        paragraph,
        start: match.index! + from,
        end: match.index! + from + text.length,
        text,
      });
      from = end;
      while (from < raw.length && /\s/u.test(raw[from])) from++;
    }
    paragraph++;
  }
  return units;
}

/** Old saved sentence analyses remain readable as paragraph learning units. */
export function paragraphAnalysis(
  record: Pick<AnalysisRecord, "source" | "chunks">,
) {
  const sources = record.chunks
    .filter((c) => c.kind === "passage")
    .flatMap((c) => JSON.parse(c.sourceJson) as SourceSentence[]);
  const rows = new Map(
    record.chunks
      .filter((c) => c.kind === "passage" && c.resultJson)
      .flatMap(
        (c) => chunkResultSchema.parse(JSON.parse(c.resultJson!)).sentences,
      )
      .map((row) => [row.id, row]),
  );
  const groups = new Map<number, SourceSentence[]>();
  for (const source of sources)
    groups.set(source.paragraph, [
      ...(groups.get(source.paragraph) || []),
      source,
    ]);
  const summaryChunk = record.chunks.find(
    (c) => c.kind === "summary" && c.resultJson,
  );
  const summary = summaryChunk
    ? summarySchema.parse(JSON.parse(summaryChunk.resultJson!))
    : null;
  return [...groups.values()].map((group) => {
    const first = group[0],
      last = group.at(-1)!;
    const source = {
      ...first,
      end: last.end,
      text: record.source.slice(first.start, last.end),
    };
    const available = group.flatMap((item) =>
      rows.has(item.id) ? [{ source: item, row: rows.get(item.id)! }] : [],
    );
    if (!available.length) return { source, result: null };
    const offset = (a: z.infer<typeof anchor>, start: number) => ({
      ...a,
      start: a.start + start - first.start,
      end: a.end + start - first.start,
    });
    const features = available.flatMap(({ source: item, row }) =>
      row.features.map((f) => ({
        ...f,
        anchors: f.anchors.map((a) => offset(a, item.start)),
        ...(f.vocabulary
          ? {
              vocabulary: {
                ...f.vocabulary,
                ...offset(f.vocabulary, item.start),
              },
            }
          : {}),
      })),
    );
    const distinct = features.filter(
      (f, i) =>
        features.findIndex(
          (other) =>
            other.category === f.category &&
            other.title.fr.toLocaleLowerCase() ===
              f.title.fr.toLocaleLowerCase(),
        ) === i,
    );
    const result: SentenceResult = {
      ...available[0].row,
      id: first.id,
      curated: available.every((a) => a.row.curated),
      translation: available.map((a) => a.row.translation).join(" "),
      meaning:
        groups.size === 1 && summary
          ? summary.meaning
          : available[0].row.meaning,
      words: available.flatMap(({ source: item, row }) =>
        row.words.map((word) => ({ ...word, ...offset(word, item.start) })),
      ),
      features: distinct,
      structure: [],
      nuances: available.flatMap((a) => a.row.nuances).slice(0, 2),
    };
    return { source, result };
  });
}

export function recommendedVocabulary(record: Pick<AnalysisRecord, "chunks">) {
  const all = vocabularyFromAnalysis(record);
  const summary = record.chunks.find(
    (c) => c.kind === "summary" && c.resultJson,
  );
  const selected = summary
    ? summarySchema.parse(JSON.parse(summary.resultJson!)).vocabularyLemmas
    : undefined;
  if (selected) return all.filter((word) => selected.includes(word.lemma));
  const curated = record.chunks.some(
    (c) =>
      c.kind === "passage" &&
      c.resultJson &&
      chunkResultSchema
        .parse(JSON.parse(c.resultJson))
        .sentences.some((row) => row.curated),
  );
  if (curated) return all.slice(0, 12);
  // Conservative compatibility view for legacy analyses until regenerated.
  const common = new Set(
    "bonjour bien cordialement être avoir aller faire dire pouvoir vouloir devoir savoir je tu il elle on nous vous ils elles ce ça que qui un une le la les des du de en y à et ou car mais dans pour avec pas ne plus très tout même notre votre son sa ses mon ma mes leur leurs".split(
      " ",
    ),
  );
  return all
    .filter(
      (word) =>
        !common.has(word.lemma.toLocaleLowerCase("fr")) &&
        !/propre|pronom|déterminant|article/iu.test(word.partOfSpeech) &&
        !/^[A-Z]/u.test(word.lemma),
    )
    .sort(
      (a, b) =>
        Number(b.lemma.includes(" ")) - Number(a.lemma.includes(" ")) ||
        b.lemma.length - a.lemma.length,
    )
    .slice(0, 12);
}
export function vocabularyFromAnalysis(record: Pick<AnalysisRecord, "chunks">) {
  const map = new Map<string, AnalysisLexeme>();
  for (const chunk of record.chunks)
    if (chunk.kind === "passage" && chunk.resultJson)
      for (const sentence of chunkResultSchema.parse(
        JSON.parse(chunk.resultJson),
      ).sentences)
        for (const word of [
          ...sentence.words,
          ...sentence.features.flatMap((f) =>
            f.vocabulary ? [f.vocabulary] : [],
          ),
        ]) {
          const key = word.lemma
            .normalize("NFC")
            .toLocaleLowerCase("fr")
            .replace(/[’‘]/g, "'")
            .replace(/^(?:le |la |les |un |une |des |l')/, "")
            .replace(/\s+/g, " ")
            .trim();
          if (!map.has(key)) map.set(key, word);
        }
  return [...map.values()];
}
