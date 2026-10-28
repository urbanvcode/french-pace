import test from "node:test";
import assert from "node:assert/strict";
import { schedule } from "../src/lib/ai/srs";
import { alignAnalysisToSource, alignQuizEvidence, normalizeAnalysisInput, parseJson, validateAnalysis, wordCount } from "../src/lib/schemas";
import { sampleAnalysis, sampleText } from "../src/lib/sample";
import { parseRfi, checkRfiUrl } from "../src/lib/ingestion/rfi";
import { youtubeId } from "../src/lib/ingestion/youtube";
import { cliArgs, extractCliResponse } from "../src/lib/ai/local-cli";
const now = new Date("2026-09-21T12:00:00Z");
const card = { repetitions: 0, intervalDays: 0, easeFactor: 2.5 };
test("SM-2 advances 1 day, 6 days, then easiness-scaled intervals", () => {
  const first = schedule(card, "good", now);
  assert.equal(first.intervalDays, 1);
  const second = schedule(first, "good", now);
  assert.equal(second.intervalDays, 6);
  const third = schedule(second, "good", now);
  assert.equal(third.intervalDays, 15);
});
test("lapse resets repetitions, schedules 10m relearning, and clamps ease", () => {
  const r = schedule(
    { ...card, repetitions: 8, intervalDays: 30, easeFactor: 1.3 },
    "again",
    now,
  );
  assert.equal(r.repetitions, 0);
  assert.equal(r.easeFactor, 1.3);
  assert.equal(r.nextReviewDate.getTime() - now.getTime(), 600000);
});
test("valid study payload preserves source and has evidence-backed answers", () => {
  assert.equal(
    validateAnalysis(sampleAnalysis, sampleText).quizQuestions.length,
    5,
  );
});
test("rejects hallucinated evidence, changed transcript, and identical options", () => {
  const bad = structuredClone(sampleAnalysis);
  bad.quizQuestions[0].evidence = "This is not in the source";
  assert.throws(() => validateAnalysis(bad, sampleText), /exact quote/);
  const rewrite = structuredClone(sampleAnalysis);
  rewrite.sentences[0].frenchText = "Inventé.";
  assert.throws(() => validateAnalysis(rewrite, sampleText), /entire source/);
  const dup = structuredClone(sampleAnalysis);
  dup.quizQuestions[0].optionB = dup.quizQuestions[0].optionA;
  assert.throws(() => validateAnalysis(dup, sampleText), /distinct/);
});
test("normalizes common AI quiz variations before strict validation", () => {
  const candidate = structuredClone(sampleAnalysis) as unknown as { quizQuestions: Array<Record<string, unknown>> };
  candidate.quizQuestions[0].targetSkill = "author-intent";
  candidate.quizQuestions[0].distractorNotes = { A: "", B: "", C: "", D: "" };
  const normalized = normalizeAnalysisInput(candidate) as typeof sampleAnalysis;
  assert.equal(normalized.quizQuestions[0].targetSkill, "tone_opinion");
  assert.ok(normalized.quizQuestions[0].distractorNotes.B.length > 0);
  assert.equal(validateAnalysis(normalized, sampleText).quizQuestions.length, 5);
});
test("restores exact source paragraphs when AI segmentation rewrites text", () => {
  const changed = structuredClone(sampleAnalysis);
  changed.sentences[0].frenchText = "Texte légèrement réécrit.";
  const aligned = alignAnalysisToSource(changed, [{ frenchText: sampleText }]);
  assert.equal(validateAnalysis(aligned, sampleText).sentences[0].frenchText, sampleText);
});
test("replaces paraphrased quiz evidence with the closest exact source sentence", () => {
  const changed = structuredClone(sampleAnalysis);
  changed.quizQuestions[0].evidence = "Une paraphrase absente du texte.";
  const aligned = alignQuizEvidence(changed, sampleText);
  assert.equal(validateAnalysis(aligned, sampleText).quizQuestions.length, 5);
});
test("manual fenced JSON is accepted, malformed JSON is rejected", () => {
  assert.deepEqual(parseJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.throws(() => parseJson("{broken}"));
});
test("word counter handles French apostrophes and hyphens", () => {
  assert.equal(wordCount("Aujourd’hui, l’oiseau fait son nid."), 5);
  assert.equal(wordCount("Peut-être, oui !"), 2);
});
test("RFI parser targets full transcript and extracts JSON-LD audio", () => {
  const p = parseRfi(
    '<h1>Le journal</h1><p>Not the transcript</p><div class="m-transcription__content"><p>Bonjour.</p><p>Voici le journal.</p></div><script type="application/ld+json">{"audio":{"contentUrl":"https://aod-fle.akamaized.net/a.mp3"}}</script>',
    "https://francaisfacile.rfi.fr/fr/test",
  );
  assert.equal(p.rawText, "Bonjour.\n\nVoici le journal.");
  assert.equal(p.audioUrl, "https://aod-fle.akamaized.net/a.mp3");
});
test("ingestion rejects local URLs, credentials, ports, and disguised hosts", () => {
  for (const u of [
    "http://rfi.fr",
    "https://localhost",
    "https://rfi.fr.evil.com",
    "https://user@rfi.fr",
    "https://rfi.fr:123",
  ])
    assert.throws(() => checkRfiUrl(u));
  assert.equal(youtubeId("https://youtu.be/abcdefghijk"), "abcdefghijk");
  assert.throws(() =>
    youtubeId("https://youtube.com.evil.com/watch?v=abcdefghijk"),
  );
});
test("local CLI adapters extract final JSON and reject failed turns", () => {
  assert.equal(
    extractCliResponse(
      "gemini-cli",
      JSON.stringify({ response: '{"ok":true}' }),
    ),
    '{"ok":true}',
  );
  assert.equal(
    extractCliResponse(
      "codex-cli",
      '{"type":"thread.started"}\n{"type":"item.completed","item":{"type":"agent_message","text":"done"}}',
    ),
    "done",
  );
  assert.throws(() =>
    extractCliResponse("codex-cli", '{"type":"turn.failed"}'),
  );
  // A reconnect notice followed by a completed turn keeps the answer.
  assert.equal(
    extractCliResponse(
      "codex-cli",
      '{"type":"error","message":"Reconnecting... 1/5"}\n{"type":"item.completed","item":{"type":"agent_message","text":"done"}}\n{"type":"turn.completed"}',
    ),
    "done",
  );
  assert.throws(
    () =>
      extractCliResponse(
        "codex-cli",
        '{"type":"error","message":"stream disconnected before completion"}',
      ),
    /stream disconnected/,
  );
  assert.ok(cliArgs("codex-cli").includes("read-only"));
  assert.ok(cliArgs("codex-cli").includes("shell_tool"));
});

test("dailyWordsSchema auto-heals missing conjugations and exercise without throwing", () => {
  const { dailyWordsSchema } = require("../src/lib/vocabulary");
  const parsed = dailyWordsSchema.parse({
    words: [
      {
        french: "la consultation",
        english: "consultation",
        definitionFrench: "Entrevue avec un médecin pour un avis médical.",
        grammarFrench: "Nom féminin.",
        partOfSpeech: "nom",
        cefrLevel: "B1",
        pronunciation: "/kɔ̃.syl.ta.sjɔ̃/",
        gender: "féminin",
        plural: "consultations",
        register: "courant",
        notes: "Usage médical courant",
        examples: [
          { french: "J'ai pris une consultation.", english: "I booked a consultation." },
          { french: "La consultation dure vingt minutes.", english: "The consultation lasts 20 minutes." },
        ],
        collocations: ["prendre une consultation"],
        wordFamily: ["consulter"],
        commonMistake: "Faux ami.",
        commonMistakeEnglish: "Not a council.",
        // Notice: conjugations and exercise are undefined, exactly like the user's error!
      },
    ],
  });
  assert.equal(parsed.words.length, 1);
  assert.deepEqual(parsed.words[0].conjugations, []);
  assert.ok(parsed.words[0].exercise);
  assert.equal(parsed.words[0].exercise.options.length, 4);
});

test("daily vocabulary duplicate detection ignores accents and noun articles", () => {
  const { findDuplicateVocabularyWords } = require("../src/lib/vocabulary");
  assert.deepEqual(
    findDuplicateVocabularyWords(["le café", "une amie", "cafe"], ["un cafe", "l’amie"]),
    ["le café", "une amie", "cafe"],
  );
  assert.deepEqual(
    findDuplicateVocabularyWords(["la gare", "gare", "un billet"]),
    ["gare"],
  );
});
