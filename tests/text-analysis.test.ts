// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  segmentAnalysis,
  analysisChunks,
  analysisWordCount,
  validateChunk,
  vocabularyFromAnalysis,
} from "../src/lib/text-analysis";
import { analysisSentence } from "./fixtures/text-analysis";
import { localResetMatches } from "../src/lib/data-reset-catalog";
import {
  segmentParagraphs,
  paragraphAnalysis,
  recommendedVocabulary,
} from "../src/lib/text-analysis";
import {
  decodeGeneratedChunk,
  resolveQuote,
} from "../src/lib/text-analysis-generation";

test("source offsets preserve paragraphs, accents, contractions, repeated words and fragments", () => {
  const source =
    "  J’ai déjà lu ce livre. Je le relis !\n\nBien que j’aie fini, je lirais encore.\nUne phrase sans point  ";
  const segments = segmentAnalysis(source);
  assert.ok(segments.length >= 4);
  for (const sentence of segments)
    assert.equal(source.slice(sentence.start, sentence.end), sentence.text);
  assert.equal(segments[0].paragraph, 0);
  assert.ok(segments.at(-1)!.paragraph > 0);
  assert.equal(
    segments.reduce((n, s) => n + analysisWordCount(s.text), 0),
    analysisWordCount(source),
  );
});
test("chunks bound long sentences, respect the 3000-word limit, and retain every token", () => {
  const source = Array.from({ length: 3000 }, (_, i) =>
    i % 130 === 0 ? "français," : "mot",
  ).join(" ");
  const sentences = segmentAnalysis(source),
    chunks = analysisChunks(sentences);
  assert.equal(
    sentences.reduce((n, s) => n + analysisWordCount(s.text), 0),
    3000,
  );
  assert.ok(
    chunks.every(
      (chunk) =>
        chunk.reduce((n, s) => n + analysisWordCount(s.text), 0) <= 150,
    ),
  );
  assert.throws(() => segmentAnalysis(source + " mot"));
  assert.throws(() => segmentAnalysis("   "));
});
test("validation requires exact anchors and complete per-occurrence lexical coverage", () => {
  const sources = segmentAnalysis("Je lis, je lis.");
  const row = analysisSentence(sources[0]);
  assert.equal(
    validateChunk({ sentences: [row] }, sources).sentences[0].words.length,
    4,
  );
  assert.throws(() =>
    validateChunk(
      { sentences: [{ ...row, words: row.words.slice(1) }] },
      sources,
    ),
  );
  assert.throws(() =>
    validateChunk(
      {
        sentences: [
          {
            ...row,
            words: row.words.map((w, i) => (i ? w : { ...w, start: 1 })),
          },
        ],
      },
      sources,
    ),
  );
  assert.throws(() =>
    validateChunk({ sentences: [{ ...row, id: "wrong" }] }, sources),
  );
  assert.throws(() =>
    validateChunk(
      {
        sentences: [
          {
            ...row,
            features: [
              {
                ...row.features[0],
                anchors: [{ start: 0, end: 2, text: "Tu" }],
              },
            ],
          },
        ],
      },
      sources,
    ),
  );
  const overlapping = {
    ...row,
    features: [
      ...row.features,
      { ...row.features[0], category: "expressions", vocabulary: row.words[0] },
    ],
  };
  assert.doesNotThrow(() =>
    validateChunk({ sentences: [overlapping] }, sources),
  );
  assert.equal(
    vocabularyFromAnalysis({
      chunks: [
        {
          id: "c",
          position: 0,
          kind: "passage",
          sourceJson: JSON.stringify(sources),
          resultJson: JSON.stringify({ sentences: [row] }),
        },
      ],
    }).length,
    2,
  );
});
test("analysis reset clears drafts but leaves unrelated vocabulary and provider preferences", () => {
  assert.equal(
    localResetMatches("text-analysis", "frenchprep:text-analysis:draft"),
    true,
  );
  assert.equal(
    localResetMatches("learning-content", "frenchprep:text-analysis:language"),
    true,
  );
  assert.equal(
    localResetMatches("text-analysis", "frenchprep:ai-provider"),
    false,
  );
  assert.equal(
    localResetMatches("text-analysis", "frenchprep:vocabulary:words"),
    false,
  );
});

test("generated token ids and quotes are mapped locally, including repeated and elided text", () => {
  const sources = segmentAnalysis("Je lis, je lis.");
  const original = analysisSentence(sources[0]);
  const generated = {
    ...original,
    curated: true,
    words: original.words
      .map(({ start, end, text, ...word }, tokenIndex) => ({
        ...word,
        tokenIndex,
      }))
      .reverse(),
    features: original.features.map((feature) => ({
      ...feature,
      anchors: [{ text: "je", occurrence: 1 }],
    })),
    structure: original.structure.map((part) => ({
      ...part,
      anchors: [{ text: sources[0].text }],
    })),
  };
  const decoded = decodeGeneratedChunk({ sentences: [generated] }, sources);
  assert.equal(decoded.sentences[0].features[0].anchors[0].start, 8);
  assert.deepEqual(
    decoded.sentences[0].words.map((word) => word.text),
    ["Je", "lis", "je", "lis"],
  );
  assert.deepEqual(resolveQuote("J’ai lu", { text: "j'ai", occurrence: 0 }), {
    start: 0,
    end: 4,
    text: "J’ai",
  });
  assert.equal(
    decodeGeneratedChunk(
      { sentences: [{ ...generated, words: generated.words.slice(1) }] },
      sources,
    ).sentences[0].words.length,
    3,
  );
  assert.throws(() =>
    decodeGeneratedChunk(
      {
        sentences: [
          { ...generated, words: [generated.words[0], generated.words[0]] },
        ],
      },
      sources,
    ),
  );
  assert.throws(() =>
    resolveQuote("Je lis", { text: "missing", occurrence: 0 }),
  );
});

test("learning follows paragraphs and recommends only the AI-selected vocabulary", () => {
  const source =
    "Je lis un livre. Je lis encore.\n\nUn abri sécurisé protège les vélos.";
  assert.equal(segmentParagraphs(source).length, 2);
  const legacySources = segmentAnalysis(source);
  const record = {
    source,
    chunks: [
      {
        id: "c",
        position: 0,
        kind: "passage",
        sourceJson: JSON.stringify(legacySources),
        resultJson: JSON.stringify({
          sentences: legacySources.map(analysisSentence),
        }),
      },
      {
        id: "sum",
        position: 1,
        kind: "summary",
        sourceJson: "[]",
        resultJson: JSON.stringify({
          title: "Lecture",
          translation: "Reading",
          meaning: { fr: "Un texte.", en: "A text." },
          vocabularyLemmas: ["lire"],
        }),
      },
    ],
  };
  const paragraphs = paragraphAnalysis(record);
  assert.equal(paragraphs.length, 2);
  assert.equal(paragraphs[0].source.text, "Je lis un livre. Je lis encore.");
  assert.equal(paragraphs[0].result!.features.length, 1); // repeated grammar point deduplicated
  assert.deepEqual(
    recommendedVocabulary(record).map((word) => word.lemma),
    ["lire"],
  );
  for (const word of paragraphs[0].result!.words)
    assert.equal(
      paragraphs[0].source.text.slice(word.start, word.end),
      word.text,
    );
});
