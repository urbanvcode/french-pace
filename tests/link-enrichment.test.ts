import test, { after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { apiRecipes } from "../src/lib/generation/api/recipes";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "../src/lib/generation/engine";
import { engineFor } from "../src/lib/generation/flags";
import { isStrictSchema } from "../src/lib/generation/providers/codex-cli";
import { ProviderTruncatedError } from "../src/lib/generation/providers/errors";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import {
  TRANSLATION_BATCH,
  WINDOW,
  connectorsReplySchema,
  linkConnectorsRecipe,
  linkEnrichmentRecipes,
  linkTranslationsRecipe,
  linkVocabularyRecipe,
  translationsReplySchema,
  vocabularyReplySchema,
  type ConnectorsResult,
  type TranslationsResult,
  type VocabularyResult,
} from "../src/lib/generation/recipes/link-enrichment";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import {
  batchesOf,
  cleanAnalysisRows,
  cleanConnectorRows,
  cleanVocabularyRows,
  findWords,
  readTranslationReply,
  sentenceAround,
  translationFault,
} from "../src/lib/lesson-enrichment-rows";
import { closeLessonEnrichmentWorker, enrichLesson, useLessonEnrichmentRecipe } from "../src/lib/lesson-enrichment";
import { saveLessonPart } from "../src/lib/lessons";
import { analysisSchema, normalizeAnalysisInput } from "../src/lib/schemas";
import { linkAnalysis, analysisDefects } from "./generation/fixtures";

// Chunk 7.4: translations by sentence number, then vocabulary and connectors, one row at a time.
// Fake provider only; the live run is a separate step.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 20_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const created: string[] = [];
after(async () => {
  await closeLessonEnrichmentWorker();
  await db.lesson.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

// ---------- the source ----------

const french = (n: number) => `Le maire annonce le bilan numéro ${n} devant les commerçants du quartier.`;
const sentencesOf = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `s${i + 1}`, text: french(i + 1) }));
const article = [
  "Le maire a annoncé hier un bilan public de l’expérience menée dans la rue du marché.",
  "Pourtant, plusieurs commerçants craignaient de perdre leurs clients.",
  "En effet, les voitures ont laissé la place aux vélos dès le printemps.",
  "Par conséquent, la boulangerie du coin a vu sa fréquentation augmenter.",
  "Les habitants s’en réjouissent, mais certains regrettent le bruit des travaux.",
].map((text, i) => ({ id: `a${i + 1}`, text }));
const articleText = article.map((sentence) => sentence.text).join(" ");

// ---------- the fake provider ----------

type Kind = "translations" | "vocabulary" | "connectors";
const kindOf = (prompt: string): Kind =>
  prompt.startsWith("Tu traduis") ? "translations" : prompt.startsWith("Tu prépares") ? "vocabulary" : "connectors";
type Asked = { index: number; french: string }[];
const askedIn = (prompt: string) => JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)) as Asked;
type Reply = (request: CompletionRequest, call: number, asked: Asked) => unknown;

function fakeProvider(replies: Partial<Record<Kind, Reply>>) {
  const calls: { kind: Kind; request: CompletionRequest; asked: Asked }[] = [];
  const counts: Record<Kind, number> = { translations: 0, vocabulary: 0, connectors: 0 };
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      const kind = kindOf(request.prompt);
      const asked = askedIn(request.prompt);
      calls.push({ kind, request, asked });
      const reply = replies[kind];
      if (!reply) throw new Error(`Unexpected ${kind} call`);
      const value = reply(request, ++counts[kind], asked);
      await sleep(5);
      return { text: typeof value === "string" ? value : JSON.stringify(value), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, calls, counts, ofKind: (kind: Kind) => calls.filter((call) => call.kind === kind) };
}

/** A believable English sentence for a source one: about as long, none of its words. */
const enOf = (text: string) => `The mayor announces review number ${text.match(/\d+/)?.[0] ?? 0} in front of the local shopkeepers.`;
/** English for every asked sentence, by number. */
const english = (asked: Asked) => ({ translations: asked.map((row) => ({ index: row.index, english: enOf(row.french) })) });

async function runJob<T>(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, provider: GenerationProvider, input: unknown) {
  const named: GenerationRecipe = { ...recipe, name: `${recipe.name}-test-${Math.random().toString(36).slice(2)}`, provider };
  const id = await enqueueGenerationJob({ owner: "test", recipe: named.name, provider: "codex-cli", input });
  const worker = createGenerationWorker({ recipes: new Map([[named.name, compileGenerationRecipe(named)]]), leaseMs: 5_000, heartbeatMs: 80, pollMs: 20 });
  t.after(() => worker.close());
  await waitFor("job end", async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
  const result = await readGenerationResult(id);
  return { id, status: job.status, error: job.telemetryJson, result: result ? (result.value as T) : null, defects: result?.defects ?? [] };
}

// ---------- the setup: off, strict, separate ----------

test("the parts stay off: legacy flag, off the API, strict reply schemas, one recipe each", () => {
  assert.equal(engineFor("link-lesson", {}), "legacy");
  const api = apiRecipes({ FRENCHPREP_TEST_MODE: "1", FRENCHPREP_GENERATION_TEST_RECIPES: "1" });
  for (const recipe of linkEnrichmentRecipes) assert.equal(recipe.name in api, false);
  for (const schema of [translationsReplySchema, vocabularyReplySchema, connectorsReplySchema]) assert.equal(isStrictSchema(schema), true);
  assert.deepEqual(linkEnrichmentRecipes.map((recipe) => recipe.parts.map((part) => part.key)), [["translations"], ["vocabulary"], ["connectors"]]);
  for (const recipe of linkEnrichmentRecipes) assert.doesNotThrow(() => compileGenerationRecipe(recipe));
});

// ---------- translations by number: the row rules ----------

test("a row naming no sentence is ignored and reported, and no row moves into the gap", () => {
  const reading = readTranslationReply({ translations: [{ index: 1, english: "One" }, { index: 2, english: "Two" }, { index: 9, english: "Nine" }] }, 3);
  assert.deepEqual([...reading.english], [[0, "One"], [1, "Two"]]);
  assert.deepEqual([...reading.missing.keys()], [2]);
  assert.equal(reading.missing.get(2)!.code, "translation_missing");
  assert.equal(reading.stray.length, 1);
  assert.equal(reading.stray[0].code, "row_out_of_range");
  assert.equal(reading.stray[0].path, "9");
  for (const bad of [0, -1, 4, 1.5, "x", null])
    assert.equal(readTranslationReply([{ index: bad, english: "x" }], 3).stray.length, 1, String(bad));
});

test("a missing row leaves its own sentence unanswered; the rows after it keep their numbers", () => {
  const reading = readTranslationReply([{ index: 1, english: "One" }, { index: 4, english: "Four" }, { index: 3, english: "Three" }], 4);
  assert.equal(reading.english.get(0), "One");
  assert.equal(reading.english.get(2), "Three");
  assert.equal(reading.english.get(3), "Four");
  assert.equal(reading.english.has(1), false);
  assert.equal(reading.missing.get(1)!.code, "translation_missing");
});

test("two different rows for one number leave it unanswered; the same row twice counts once", () => {
  const reading = readTranslationReply(
    [{ index: 1, english: "One" }, { index: 1, english: "Uno" }, { index: 2, english: "Two" }, { index: 2, english: " Two " }],
    2,
  );
  assert.equal(reading.english.has(0), false);
  assert.equal(reading.missing.get(0)!.code, "translation_duplicate");
  assert.equal(reading.english.get(1), "Two");
});

test("a number written as text counts, an empty row and a reply that is not a list do not", () => {
  assert.equal(readTranslationReply([{ index: " 2 ", english: "Two" }], 2).english.get(1), "Two");
  const empty = readTranslationReply([{ index: 1, english: "  " }], 1);
  assert.equal(empty.missing.get(0)!.code, "translation_empty");
  const notList = readTranslationReply({ oops: true }, 2);
  assert.deepEqual([...notList.missing.values()].map((m) => m.code), ["translation_reply", "translation_reply"]);
});

test("a translation that copies the French, is empty or is far too short or long is a fault", () => {
  const source = "Le maire annonce un bilan public pour décider si cette expérience sera prolongée.";
  assert.equal(translationFault(source, source)!.code, "translation_copied");
  assert.equal(translationFault(source, "Le maire annonce un bilan public")!.code, "translation_copied");
  assert.equal(translationFault(source, " ")!.code, "translation_empty");
  assert.equal(translationFault(source, "...")!.code, "translation_empty");
  assert.equal(translationFault(source, "Ok.")!.code, "translation_length");
  assert.equal(translationFault(source, "x".repeat(400))!.code, "translation_length");
  assert.equal(translationFault(source, "The mayor announces a public review to decide whether the experiment will be extended."), null);
  // A date line has the same figures in both languages; that is not a copy (a real gate lesson was lost to this).
  const dated = "Publié le : 05/11/2026 - 20:09Modifié le : 05/11/2026 - 21:44";
  assert.equal(translationFault(dated, "Published: 05/11/2026 - 20:09 Modified: 05/11/2026 - 21:44"), null);
  assert.equal(translationFault(dated, dated)!.code, "translation_copied");
  // A name or a short phrase may stay as it is.
  assert.equal(translationFault("Paris.", "Paris."), null);
});

test("batches respect both limits, and one long item stands alone", () => {
  const items = Array.from({ length: 7 }, (_, i) => ({ n: i, size: 10 }));
  assert.deepEqual(batchesOf(items, (item) => item.size, 3, 1000).map((batch) => batch.length), [3, 3, 1]);
  assert.deepEqual(batchesOf(items, (item) => item.size, 100, 25).map((batch) => batch.length), [2, 2, 2, 1]);
  assert.deepEqual(batchesOf([{ n: 0, size: 99 }, { n: 1, size: 1 }], (item) => item.size, 5, 10).map((batch) => batch.length), [1, 1]);
});

// ---------- translations as a job ----------

test("a long lesson goes in batches at the same time, each by number, and every sentence gets its own English", async (t) => {
  const count = TRANSLATION_BATCH.sentences * 2 + 5;
  const fake = fakeProvider({ translations: (_request, _call, asked) => english(asked) });
  const { status, result } = await runJob<TranslationsResult>(t, linkTranslationsRecipe, fake.provider, { title: "Bilan", level: "B1", sentences: sentencesOf(count) });
  assert.equal(status, "completed");
  assert.deepEqual(fake.ofKind("translations").map((call) => call.asked.length).sort((a, b) => b - a), [TRANSLATION_BATCH.sentences, TRANSLATION_BATCH.sentences, 5]);
  assert.equal(result!.rows.length, count);
  assert.deepEqual(result!.rows.map((row) => row.sentenceId), sentencesOf(count).map((s) => s.id));
  assert.equal(result!.rows[44].englishText, enOf(french(45)));
  assert.deepEqual(result!.missing, []);
  assert.equal(fake.calls[0].request.stage, "enrich");
  assert.equal(fake.calls[0].request.reasoning, "low");
  assert.equal(fake.calls[0].request.responseFormat?.type, "json-schema");
});

test("a reply never decides which sentence it is for: a retyped or reordered row can't change the French or the place", async (t) => {
  const fake = fakeProvider({
    translations: (_request, _call, asked) => ({
      // Reversed, with invented French beside the number: only the number and the English count.
      translations: [...asked].reverse().map((row) => ({ index: row.index, french: "Du français inventé.", text: "Du français inventé.", english: enOf(row.french) })),
    }),
  });
  const { result } = await runJob<TranslationsResult>(t, linkTranslationsRecipe, fake.provider, { title: "Bilan", level: "B1", sentences: sentencesOf(4) });
  assert.deepEqual(result!.rows.map((row) => [row.sentenceId, row.englishText]), [1, 2, 3, 4].map((n) => [`s${n}`, enOf(french(n))]));
  assert.equal(JSON.stringify(result).includes("inventé"), false);
});

test("a batch that fails is asked again alone, and the other batches aren't touched", async (t) => {
  const count = TRANSLATION_BATCH.sentences * 2;
  const fake = fakeProvider({
    translations: (_request, call, asked) => {
      // The second call to start is one of the two batches; it throws once. Everything else works.
      if (call === 2) throw new Error("network down");
      return english(asked);
    },
  });
  const { status, result } = await runJob<TranslationsResult>(t, linkTranslationsRecipe, fake.provider, { title: "Bilan", level: "B1", sentences: sentencesOf(count) });
  assert.equal(status, "completed");
  const calls = fake.ofKind("translations");
  assert.equal(calls.length, 3);
  assert.equal(calls[2].asked.length, TRANSLATION_BATCH.sentences, "the repair asks only the failed batch");
  const failed = new Set(calls[2].asked.map((row) => row.french));
  assert.equal(calls[0].asked.some((row) => failed.has(row.french)) && calls[1].asked.some((row) => failed.has(row.french)), false);
  assert.equal(result!.rows.length, count);
  assert.deepEqual(result!.missing, []);
});

test("one bad row is asked again alone; the good rows stay as they were", async (t) => {
  const fake = fakeProvider({
    translations: (_request, call, asked) => ({
      translations: asked.map((row) => ({ index: row.index, english: call === 1 && row.index === 3 ? row.french : enOf(row.french) })),
    }),
  });
  const { status, result } = await runJob<TranslationsResult>(t, linkTranslationsRecipe, fake.provider, { title: "Bilan", level: "B1", sentences: sentencesOf(6) });
  assert.equal(status, "completed");
  const calls = fake.ofKind("translations");
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].asked.map((row) => row.french), [french(3)]);
  assert.equal(result!.rows.length, 6);
  assert.equal(result!.rows[2].englishText, enOf(french(3)), "the repaired sentence is numbered 1 in its own call and still lands on sentence 3");
  assert.deepEqual(result!.rows.map((row) => row.englishText), [1, 2, 3, 4, 5, 6].map((n) => enOf(french(n))));
  assert.deepEqual(result!.missing, []);
});

test("a sentence that is the same in English (a name line) is accepted once it is asked again, not lost", async (t) => {
  const line = "Marine Le Bègue, Mexico, RFI, merci beaucoup.";
  const sentences = [...sentencesOf(2), { id: "byline", text: line }];
  const fake = fakeProvider({
    translations: (_request, _call, asked) => ({ translations: asked.map((row) => ({ index: row.index, english: row.french === line ? line : enOf(row.french) })) }),
  });
  const { status, result } = await runJob<TranslationsResult>(t, linkTranslationsRecipe, fake.provider, { title: "Bilan", level: "B1", sentences });
  assert.equal(status, "completed");
  assert.equal(fake.ofKind("translations").length, 2, "one try and one repair");
  assert.deepEqual(result!.missing, []);
  assert.equal(result!.rows.find((row) => row.sentenceId === "byline")!.englishText, line);
});

test("a sentence that stays bad is dropped alone and reported; the part still finishes with the rest", async (t) => {
  const fake = fakeProvider({
    translations: (_request, _call, asked) => ({
      translations: asked.filter((row) => row.french !== french(2)).map((row) => ({ index: row.index, english: enOf(row.french) })),
    }),
  });
  const { status, result } = await runJob<TranslationsResult>(t, linkTranslationsRecipe, fake.provider, { title: "Bilan", level: "B1", sentences: sentencesOf(4) });
  assert.equal(status, "completed");
  assert.equal(fake.ofKind("translations").length, 3, "one try and the two repairs, no more");
  assert.deepEqual(result!.rows.map((row) => row.sentenceId), ["s1", "s3", "s4"]);
  assert.deepEqual(result!.missing, ["s2"]);
  assert.ok(result!.notes.some((note) => note.code === "translation_dropped" && note.path === "s2"));
});

test("a reply that was cut off is halved, and only that batch is", async (t) => {
  let cut = 0;
  const fake = fakeProvider({
    translations: (request, _call, asked) => {
      if (asked.length === 8 && !cut++)
        throw new ProviderTruncatedError({ provider: "codex-cli", model: null, partialText: "", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } });
      return english(asked);
    },
  });
  const { status, result } = await runJob<TranslationsResult>(t, linkTranslationsRecipe, fake.provider, { title: "Bilan", level: "B1", sentences: sentencesOf(8) });
  assert.equal(status, "completed");
  assert.deepEqual(fake.ofKind("translations").map((call) => call.asked.length), [8, 4, 4]);
  assert.equal(result!.rows.length, 8);
});

test("if every call fails the part fails, with the error, and nothing is invented", async (t) => {
  const fake = fakeProvider({
    translations: () => {
      throw new Error("network down");
    },
  });
  const { status, result, error } = await runJob<TranslationsResult>(t, linkTranslationsRecipe, fake.provider, { title: "Bilan", level: "B1", sentences: sentencesOf(3) });
  assert.equal(status, "failed");
  assert.equal(result, null);
  assert.match(error, /network down/u);
});

test("only the sentences asked for are sent, with the ones before them as context to read", async (t) => {
  const fake = fakeProvider({ translations: (_request, _call, asked) => english(asked) });
  const { result } = await runJob<TranslationsResult>(t, linkTranslationsRecipe, fake.provider, { title: "Bilan", level: "B1", sentences: sentencesOf(6), only: ["s4"] });
  assert.deepEqual(fake.calls[0].asked.map((row) => row.french), [french(4)]);
  assert.ok(fake.calls[0].request.prompt.includes(french(3)) && fake.calls[0].request.prompt.includes(french(2)));
  assert.deepEqual(result!.rows.map((row) => row.sentenceId), ["s4"]);
});

// ---------- the row cleaners ----------

test("words match as whole words, whatever the case, apostrophe or spacing, and not inside another word", () => {
  assert.ok(findWords("en effet", "Les voitures, En  effet, sont parties.") >= 0);
  assert.ok(findWords("l'expérience", "Il parle de l’expérience menée.") >= 0);
  assert.equal(findWords("tant", "C’est important."), -1);
  assert.equal(findWords("effet", "l’effets"), -1);
  assert.equal(findWords("", "x"), -1);
  assert.equal(sentenceAround("Il pleut. Le bilan public arrive demain ! Fin.", "bilan public"), "Le bilan public arrive demain !");
});

test("a connector row with an unknown category goes alone; a known spelling is normalised", () => {
  const rows = [
    { connector: "donc", category: "consequence", explanation: "Introduit une conséquence.", register: "courant" },
    { connector: "alors", category: "temps", explanation: "Marque le temps.", register: "courant" },
    { connector: "pourtant", category: "Opposition ", explanation: "Oppose deux faits.", register: "Courant" },
    { connector: "mais", category: "contraste", explanation: "Oppose.", register: "neutral" },
  ];
  const { rows: kept, notes } = cleanConnectorRows(rows);
  assert.deepEqual(kept.map((row) => [row.connector, row.category, row.register]), [["donc", "consequence", "courant"], ["pourtant", "opposition", "courant"], ["mais", "opposition", "courant"]]);
  assert.deepEqual(notes.map((note) => note.code).sort(), ["connector_category", "connector_category_normalised"]);
  assert.equal(notes.find((note) => note.code === "connector_category")!.path, "alors");
});

test("a connector the text doesn't hold is dropped, and a two-part connector is found in order", () => {
  const source = "Non seulement le prix baisse, mais aussi la qualité monte. Pourtant, rien ne change.";
  const row = (connector: string) => ({ connector, category: "addition", explanation: "Ajoute.", register: "soutenu" });
  const { rows, notes } = cleanConnectorRows([row("pourtant"), row("c’est pourquoi"), row("non seulement … mais aussi"), row("mais aussi … non seulement"), row("Pourtant"), row("")], source);
  assert.deepEqual(rows.map((r) => r.connector), ["pourtant", "non seulement … mais aussi"]);
  assert.deepEqual(notes.map((n) => n.code).sort(), ["connector_duplicate", "connector_empty", "connector_not_in_text", "connector_not_in_text"]);
});

test("a vocabulary row points at the source: its sentence number is corrected by the form, and nothing outside the text stays", () => {
  const word = (over: Record<string, unknown>) => ({
    french: "craindre", form: "craignaient", sentence: 2, english: "to fear", definitionFrench: "Avoir peur.", grammarFrench: "verbe", partOfSpeech: "Verbe", cefrLevel: "B2", notes: "", ...over,
  });
  const { rows, notes } = cleanVocabularyRows(
    [
      word({}),
      word({ french: "fréquentation", form: "fréquentation", sentence: 1, english: "attendance" }),
      word({ french: "inventé", form: "inventé", sentence: 3, english: "invented" }),
      word({ french: "bruit", form: "bruit", sentence: 5, english: "noise", cefrLevel: "Z9" }),
      word({ french: "craindre", form: "craignaient" }),
      word({ french: "", form: "x" }),
      word({ french: "mot", form: "mot", sentence: 1, english: "" }),
    ],
    article,
    "B1",
  );
  assert.deepEqual(rows.map((row) => row.french), ["craindre", "fréquentation", "bruit"]);
  assert.equal(rows[0].contextSentence, article[1].text, "the sentence is the source's, not the model's");
  assert.equal(rows[1].contextSentence, article[3].text, "sentence 1 was wrong; the form is in sentence 4");
  assert.equal(rows[2].cefrLevel, "B1", "an unknown level falls back to the lesson's");
  assert.equal(rows[0].partOfSpeech, "verbe");
  assert.deepEqual(notes.map((n) => n.code).sort(), ["word_duplicate", "word_empty", "word_level_defaulted", "word_no_english", "word_not_in_text", "word_sentence_corrected"]);
});

test("the old analysis keeps its usable questions and its good connector when one connector row is bad", () => {
  const cleaned = cleanAnalysisRows(analysisDefects.badConnectorCategory());
  const parsed = analysisSchema.safeParse(normalizeAnalysisInput(cleaned));
  assert.equal(parsed.success, true);
  assert.equal(parsed.data?.quizQuestions.length, 3);
  assert.equal(parsed.data?.connectors.length, 1);
  assert.equal(analysisSchema.safeParse(normalizeAnalysisInput(linkAnalysis())).success, true);
});

// ---------- vocabulary and connectors as jobs ----------

const vocabReply = (words: Record<string, unknown>[]) => ({ words });
const goodWord = { french: "craindre", form: "craignaient", sentence: 2, english: "to fear", definitionFrench: "Avoir peur.", grammarFrench: "verbe transitif", partOfSpeech: "verbe", cefrLevel: "B2", notes: "" };

test("vocabulary keeps only rows the source holds, takes the context from the source and reports each drop", async (t) => {
  const fake = fakeProvider({
    vocabulary: () =>
      vocabReply([
        goodWord,
        { ...goodWord, french: "fréquentation", form: "fréquentation", sentence: 4, english: "attendance" },
        { ...goodWord, french: "gouvernance", form: "gouvernance", sentence: 1, english: "governance" },
        { ...goodWord, french: "bruit", form: "bruit", sentence: 5, english: "noise" },
      ]),
  });
  const { status, result } = await runJob<VocabularyResult>(t, linkVocabularyRecipe, fake.provider, { title: "Bilan", level: "B1", sentences: article });
  assert.equal(status, "completed");
  assert.equal(fake.calls.length, 1, "the article is under the window, so one call");
  assert.deepEqual(result!.rows.map((row) => row.french), ["craindre", "fréquentation", "bruit"]);
  assert.equal(result!.rows[0].contextSentence, article[1].text);
  assert.deepEqual(result!.notes.map((note) => [note.code, note.path]), [["word_not_in_text", "gouvernance"]]);
  assert.ok(articleText.includes(result!.rows[1].contextSentence));
});

test("a long text goes in windows at the same time, and a word two windows pick is listed once", async (t) => {
  const long = Array.from({ length: WINDOW.sentences + 10 }, (_, i) => ({ id: `l${i + 1}`, text: i % 2 ? "Les commerçants craignaient pourtant le bruit." : "Le maire annonce un bilan public sur la fréquentation." }));
  // Each window has all three words in it, and each picks all three.
  const pick = (asked: Asked, french: string, form: string, english: string) => ({ ...goodWord, french, form, english, sentence: asked.findIndex((row) => row.french.includes(form)) + 1 });
  const fake = fakeProvider({
    vocabulary: (_request, _call, asked) =>
      vocabReply([pick(asked, "craindre", "craignaient", "to fear"), pick(asked, "bruit", "bruit", "noise"), pick(asked, "fréquentation", "fréquentation", "attendance")]),
  });
  const { status, result } = await runJob<VocabularyResult>(t, linkVocabularyRecipe, fake.provider, { title: "Long", level: "B1", sentences: long });
  assert.equal(status, "completed");
  assert.equal(fake.calls.length, 2);
  assert.deepEqual(result!.rows.map((row) => row.french), ["craindre", "bruit", "fréquentation"]);
});

test("a vocabulary reply that isn't JSON is repaired as a whole; one that stays unusable fails the part", async (t) => {
  const fake = fakeProvider({ vocabulary: (_request, call) => (call === 1 ? "pas du json" : vocabReply([goodWord])) });
  const ok = await runJob<VocabularyResult>(t, linkVocabularyRecipe, fake.provider, { title: "Bilan", level: "B1", sentences: article });
  assert.equal(ok.status, "completed");
  assert.equal(fake.calls.length, 2);
  const bad = fakeProvider({ vocabulary: () => "pas du json" });
  const failed = await runJob<VocabularyResult>(t, linkVocabularyRecipe, bad.provider, { title: "Bilan", level: "B1", sentences: article });
  assert.equal(failed.status, "failed");
  assert.equal(failed.result, null);
});

test("connectors found in the text are kept; the model can't add one the text lacks", async (t) => {
  const row = (connector: string, category = "opposition") => ({ connector, category, register: "courant", explanation: "Explication courte." });
  const fake = fakeProvider({ connectors: () => ({ connectors: [row("pourtant"), row("en effet", "cause"), row("néanmoins"), row("par conséquent", "temps"), row("mais")] }) });
  const { status, result } = await runJob<ConnectorsResult>(t, linkConnectorsRecipe, fake.provider, { title: "Bilan", level: "B1", sentences: article });
  assert.equal(status, "completed");
  assert.equal(fake.calls.length, 1);
  assert.deepEqual(result!.rows.map((r) => r.connector), ["pourtant", "en effet", "mais"]);
  assert.deepEqual(result!.notes.map((n) => n.code).sort(), ["connector_category", "connector_not_in_text"]);
});

test("a short text with no connector is shipped empty without a second call; a long one gets one more look", async (t) => {
  const none = fakeProvider({ connectors: () => ({ connectors: [] }) });
  const short = await runJob<ConnectorsResult>(t, linkConnectorsRecipe, none.provider, { title: "Court", level: "B1", sentences: article.slice(0, 1) });
  assert.equal(short.status, "completed");
  assert.equal(none.calls.length, 1);
  assert.deepEqual(short.result!.rows, []);
  const long = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, text: `Le maire annonce le bilan numéro ${i} devant tous les commerçants du quartier réunis ce matin.` }));
  const more = fakeProvider({ connectors: (_request, call) => ({ connectors: call === 1 ? [] : [{ connector: "devant", category: "addition", register: "courant", explanation: "Ajoute." }] }) });
  const again = await runJob<ConnectorsResult>(t, linkConnectorsRecipe, more.provider, { title: "Long", level: "B1", sentences: long });
  assert.equal(more.calls.length, 2);
  assert.deepEqual(again.result!.rows.map((r) => r.connector), ["devant"]);
});

// ---------- the lesson: parts that stand alone ----------

async function newLesson(sentences = article, analysisStatus = "pending") {
  const lesson = await db.lesson.create({
    data: {
      title: "Leçon 7.4",
      sourceType: "text",
      rawText: sentences.map((s) => s.text).join("\n\n"),
      cefrLevel: "B1",
      analysisStatus,
      sentences: { create: sentences.map((s, orderIndex) => ({ orderIndex, frenchText: s.text, englishText: "" })) },
    },
  });
  created.push(lesson.id);
  return lesson.id;
}
const useFake = (fake: ReturnType<typeof fakeProvider>) => {
  useLessonEnrichmentRecipe("translations", { ...linkTranslationsRecipe, provider: fake.provider });
  useLessonEnrichmentRecipe("vocabulary", { ...linkVocabularyRecipe, provider: fake.provider });
  useLessonEnrichmentRecipe("connectors", { ...linkConnectorsRecipe, provider: fake.provider });
};
const connectorsReply = { connectors: [{ connector: "pourtant", category: "opposition", register: "courant", explanation: "Oppose deux faits." }] };
const lessonState = (lessonId: string) =>
  db.lesson.findUniqueOrThrow({
    where: { id: lessonId },
    include: { sentences: { orderBy: { orderIndex: "asc" } }, vocabularies: true, connectors: true, parts: { orderBy: { part: "asc" } } },
  });

test("a part that fails costs the others nothing, and the French and the sentence IDs never change", async () => {
  const lessonId = await newLesson();
  const before = await lessonState(lessonId);
  const fake = fakeProvider({
    translations: () => {
      throw new Error("network down");
    },
    vocabulary: () => vocabReply([goodWord]),
    connectors: () => connectorsReply,
  });
  useFake(fake);
  const outcomes = await enrichLesson({ lessonId, provider: "codex-cli" });
  assert.deepEqual(outcomes.map((o) => [o.part, o.status]), [["translations", "failed"], ["vocabulary", "done"], ["connectors", "done"]]);
  const after = await lessonState(lessonId);
  assert.equal(after.vocabularies.length, 1);
  assert.equal(after.connectors.length, 1);
  assert.equal(after.analysisStatus, "partial");
  assert.deepEqual(after.parts.map((p) => [p.part, p.status]), [["connectors", "done"], ["translations", "failed"], ["vocabulary", "done"]]);
  assert.deepEqual(after.sentences.map((s) => [s.id, s.frenchText]), before.sentences.map((s) => [s.id, s.frenchText]));
  assert.ok(after.sentences.every((s) => s.englishText === ""));
});

test("running it again asks only for what is missing, and for a part with some sentences left, only those sentences", async () => {
  const lessonId = await newLesson();
  const first = fakeProvider({
    translations: (_request, _call, asked) => ({
      translations: asked.filter((row) => !row.french.startsWith("Pourtant")).map((row) => ({ index: row.index, english: enOf(row.french) })),
    }),
    vocabulary: () => vocabReply([goodWord]),
    connectors: () => connectorsReply,
  });
  useFake(first);
  const run1 = await enrichLesson({ lessonId, provider: "codex-cli" });
  assert.equal(run1[0].status, "failed");
  assert.equal(run1[0].missing, 1);
  assert.equal(run1[0].saved, 4, "the four that worked are saved");
  const mid = await lessonState(lessonId);
  assert.equal(mid.sentences.filter((s) => s.englishText).length, 4);
  const saved = mid.sentences.map((s) => s.englishText);

  const second = fakeProvider({ translations: (_request, _call, asked) => english(asked) });
  useFake(second);
  const run2 = await enrichLesson({ lessonId, provider: "codex-cli" });
  assert.deepEqual(run2.map((o) => [o.part, o.status]), [["translations", "done"], ["vocabulary", "skipped"], ["connectors", "skipped"]]);
  assert.equal(second.calls.length, 1, "no call for the parts that were done");
  assert.deepEqual(second.calls[0].asked.map((row) => row.french), [article[1].text]);
  const end = await lessonState(lessonId);
  assert.equal(end.sentences.every((s) => s.englishText), true);
  assert.equal(end.sentences.filter((s, i) => i !== 1 && s.englishText === saved[i]).length, 4, "what was saved before is untouched");
  assert.equal(end.vocabularies.length, 1);
});

test("a lesson already finished is left alone, as every old lesson is", async () => {
  const lessonId = await newLesson(article, "ready");
  const fake = fakeProvider({});
  useFake(fake);
  const outcomes = await enrichLesson({ lessonId, provider: "codex-cli" });
  assert.deepEqual(outcomes.map((o) => o.status), ["skipped", "skipped", "skipped"]);
  assert.equal(fake.calls.length, 0);
});

test("with the questions saved beside them, the three parts make the lesson ready", async () => {
  const lessonId = await newLesson();
  const fake = fakeProvider({ translations: (_r, _c, asked) => english(asked), vocabulary: () => vocabReply([goodWord]), connectors: () => connectorsReply });
  useFake(fake);
  await enrichLesson({ lessonId, provider: "codex-cli" });
  const question = linkAnalysis().quizQuestions.map((q) => ({ ...q, evidence: article[0].text }));
  await saveLessonPart(lessonId, "questions", question);
  const done = await lessonState(lessonId);
  assert.equal(done.analysisStatus, "ready");
  assert.equal(done.parts.length, 4);
});
