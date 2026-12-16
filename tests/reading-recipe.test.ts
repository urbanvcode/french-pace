// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { compileGenerationRecipe, readGenerationResult, validateRecipe, type GenerationRecipe } from "../src/lib/generation/engine";
import { apiRecipes } from "../src/lib/generation/api/recipes";
import { engineFor } from "../src/lib/generation/flags";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import {
  READING_RECIPE,
  ladderForQuestions,
  readingDocumentPart,
  readingDocumentPrompt,
  readingQuestionRules,
  readingQuestionsPart,
  readingRecipe,
  snapQuote,
  tidyReply,
  type ReadingInput,
  type ReadingResult,
} from "../src/lib/generation/recipes/reading";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import { activityExerciseSchema, balanceChoiceAnswers, validateNewReadingQuiz, type ActivityExercise } from "../src/lib/schedule/activity-content";
import { depthLadderGuidance } from "../src/lib/schedule/depth-ladder";
import type { Activity } from "../src/lib/schedule/planner";

// Chunk 6.1: the reading recipe. Fake provider only; the live eval is scripts/live-eval-reading.mts.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const activity = (extra: Record<string, unknown> = {}) => ({
  id: "a1",
  skill: "reading" as const,
  title: "Lecture du jour",
  minutes: 20,
  cefrLevel: "B1",
  objective: "Distinguer les faits des opinions dans un article de quartier.",
  ...extra,
});

const FIRST =
  "Le marché du quartier ouvre désormais à seize heures le jeudi. La mairie explique que les habitants qui travaillent ne pouvaient jamais y aller. Nadia, infirmière, rentre maintenant à pied et choisit ses légumes tranquillement. Paul, fromager depuis vingt ans, termine plus tard et voit moins ses enfants le soir. Il reconnaît pourtant que le nombre de clients a augmenté pendant le premier mois.";
const SECOND =
  "Une marchande de fruits s’inquiète pour sa clientèle fidèle depuis ce changement. Ses clients âgés venaient le matin et ils ont presque disparu de ses comptes. La municipalité promet un petit marché de producteurs le samedi matin, à titre d’essai seulement. Elle publiera un bilan complet au mois de décembre prochain. Si la majorité des commerçants le demande, les anciens horaires pourraient revenir dès janvier.";
const english = (text: string) => `This is the English version of the text, and the words of it are in the same order for the learner to read. ${"x".repeat(Math.max(0, text.length - 110))}`;

const documentReply = (passages = [FIRST, SECOND], extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    title: "Le marché change d’horaires",
    activityMission: "Vous allez distinguer ce que disent les habitants et ce que décide la mairie.",
    instructions: "Lisez les deux textes, puis répondez aux questions en vous appuyant sur les passages.",
    hints: ["Repérez qui parle."],
    passages: passages.map((text, index) => ({ title: `Texte ${index + 1}`, text, englishTranslation: english(text) })),
    ...extra,
  });

const quotes = [...FIRST.split(/(?<=\.)\s+/u), ...SECOND.split(/(?<=\.)\s+/u)];
function question(index: number, id = `q${index}`, label = "Réponse") {
  const options = [`${label} juste ${index}`, `${label} fausse A${index}`, `${label} fausse B${index}`, `${label} fausse C${index}`];
  return {
    v: 1,
    id,
    kind: "choice",
    prompt: { text: `${label} : question ${index} sur un point précis du document ?`, textEnglish: `${label}: question ${index}?` },
    options,
    correctIndex: 0,
    rationale: {
      whyCorrect: `Le document le dit clairement au point ${index}.`,
      perOption: options.map((answer, i) => ({
        answer,
        why: i === 0 ? `Cette option correspond à ce que dit le document (${index}).` : `Cette option contredit ce que dit le document (${index}).`,
      })),
      evidence: [{ quote: quotes[index % quotes.length] }],
    },
    targets: { skill: "detail" },
  };
}
const questionsReply = (count = 7) => JSON.stringify(Array.from({ length: count }, (_, i) => question(i + 1)));

const isDocument = (request: CompletionRequest) => request.prompt.startsWith("Tu écris UNIQUEMENT le document");
const isReview = (request: CompletionRequest) => request.prompt.startsWith("Tu relis");
const isSecondLook = (request: CompletionRequest) => request.prompt.startsWith("Un premier relecteur");
const asked = (prompt: string) => [...new Set([...prompt.matchAll(/^(q\d+) \(choice\) :/gmu)].map((match) => match[1]))];
const solvedAll = (prompt: string) => asked(prompt).map((id) => ({ id, answer: 0, quote: "marché" }));
const clean = (prompt: string) => JSON.stringify({ solved: solvedAll(prompt), findings: [] });
const blocking = (prompt: string, id: string, code = "no_support", quote = "marché") =>
  JSON.stringify({ solved: solvedAll(prompt), findings: [{ id, code, severity: "blocking", quote, reason: "Le document n’en parle pas." }] });
const confirmAll = (prompt: string) =>
  JSON.stringify({ verdicts: [...prompt.matchAll(/^(\d+)\. q\d+,/gmu)].map((match) => ({ index: Number(match[1]), confirmed: true, reason: "Vérifié." })) });

type Replies = {
  document?: (request: CompletionRequest, call: number) => string;
  questions?: (request: CompletionRequest, call: number) => string;
  review?: (request: CompletionRequest, call: number) => string;
};
function fakeProvider({ document, questions, review }: Replies = {}) {
  const documents: CompletionRequest[] = [];
  const writes: CompletionRequest[] = [];
  const reviews: CompletionRequest[] = [];
  const seconds: CompletionRequest[] = [];
  const order: string[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      if (request.prompt.startsWith("Tu es un élève malin")) return { text: JSON.stringify({ moves: [] }), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } } as never; // the guess test finds no clue
      let text: string;
      if (isDocument(request)) {
        documents.push(request);
        order.push("document");
        text = (document ?? (() => documentReply()))(request, documents.length);
      } else if (isSecondLook(request)) {
        seconds.push(request);
        order.push("second");
        text = confirmAll(request.prompt);
      } else if (isReview(request)) {
        reviews.push(request);
        order.push("review");
        text = (review ?? ((asking) => clean(asking.prompt)))(request, reviews.length);
      } else {
        writes.push(request);
        order.push("questions");
        text = (questions ?? (() => questionsReply()))(request, writes.length);
      }
      return { text, finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  const calls = () => documents.length + writes.length + reviews.length + seconds.length;
  return { provider, documents, writes, reviews, seconds, order, calls };
}

const withProvider = (provider: GenerationProvider): GenerationRecipe => ({
  ...readingRecipe,
  name: `reading-test-${Math.random().toString(36).slice(2)}`,
  provider,
});

async function runJob(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, input: ReadingInput, expected = "completed") {
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", input });
  const worker = createGenerationWorker({
    recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]),
    leaseMs: 5_000,
    heartbeatMs: 80,
    pollMs: 20,
  });
  t.after(() => worker.close());
  await waitFor("job end", async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
  assert.equal(row.status, expected, row.telemetryJson);
  return id;
}
const shipped = async (id: string) => {
  const result = await readGenerationResult(id);
  assert.ok(result, "the job shipped a result");
  return { ...(result.value as ReadingResult), defects: result.defects };
};
const asReading = (exercise: ActivityExercise) => {
  assert.equal(exercise.format, "reading");
  return exercise as Extract<ActivityExercise, { format: "reading" }>;
};

const practiced = (count: number, verdicts?: Record<string, string>) =>
  Array.from({ length: count }, (_, version) => ({
    exercise: {
      format: "reading",
      title: `Version ${version}`,
      instructions: "Lisez le texte, puis répondez.",
      passages: [{ title: "Texte", text: FIRST, englishTranslation: english(FIRST) }],
      questions: [{ id: "old1", question: "Pourquoi Nadia rentre-t-elle à pied maintenant ?", options: ["a", "b", "c", "d"], correctIndex: 0 }],
      hints: [],
    },
    ...(verdicts ? { verdicts } : {}),
  }));

test("reading stays on the old path: legacy by default, and nothing in the app can start the recipe", () => {
  assert.equal(engineFor("reading", {}), "legacy");
  assert.equal(READING_RECIPE in apiRecipes({}), false);
  assert.equal(READING_RECIPE in apiRecipes({ FRENCHPREP_TEST_MODE: "1", FRENCHPREP_GENERATION_TEST_RECIPES: "1" }), false);
});

test("a recipe that leaves the required review out doesn't compile", () => {
  assert.throws(() => validateRecipe({ ...readingRecipe, parts: [readingDocumentPart(), readingQuestionsPart()] }), /requires the audit "review"/u);
});

test("the document prompt asks for one or two texts with their translation, and no questions", () => {
  const job = { activity: activity() as unknown as Activity, practiced: [], recent: [], context: "", variant: "v1", passageCount: 2 as const, level: "B1" };
  const two = readingDocumentPrompt(job);
  assert.match(two, /deux textes courts originaux/u);
  assert.match(two, /englishTranslation est la traduction anglaise fidèle et complète/u);
  assert.match(two, /n’écris ici ni question ni réponse/u);
  assert.match(two, /VARIANTE : v1/u);
  assert.match(two, /COHÉRENCE : avant de répondre/u);
  assert.equal([...two.matchAll(/"englishTranslation":"…"/gu)].length, 2);
  const one = readingDocumentPrompt({ ...job, passageCount: 1 });
  assert.match(one, /un seul texte court original/u);
  assert.equal([...one.matchAll(/"englishTranslation":"…"/gu)].length, 1);
  assert.doesNotMatch(one, /les deux textes/u);
});

test("a clean job takes three calls and ships a valid exercise, reviewed, with positions saved", async (t) => {
  const fake = fakeProvider();
  const id = await runJob(t, withProvider(fake.provider), { activity: activity() });
  assert.deepEqual(fake.order, ["document", "questions", "review"]);
  const { exercise, reviewed, positionsBalanced, positions, defects } = await shipped(id);
  const reading = asReading(activityExerciseSchema.parse(exercise));
  assert.equal(reviewed, true);
  assert.equal(positionsBalanced, true);
  assert.equal(reading.positionsBalanced, true);
  assert.equal(positions.reduce((sum, count) => sum + count, 0), 7);
  assert.ok(Math.max(...positions) <= 3, `positions ${positions}`);
  assert.deepEqual(defects, []);
  assert.deepEqual(reading.passages.map((passage) => passage.text), [FIRST, SECOND]);
  assert.ok(reading.passages.every((passage) => passage.englishTranslation));
  assert.equal(reading.activityMission, "Vous allez distinguer ce que disent les habitants et ce que décide la mairie.");
  assert.equal(reading.questions.length, 7);
  assert.ok(reading.questions.every((q) => q.evidence && q.questionEnglish && q.responseType === "choice"));
  assert.doesNotThrow(() => validateNewReadingQuiz(reading, 2));
  // Nothing rotates the saved positions again.
  assert.deepEqual(balanceChoiceAnswers(reading, "attempt"), reading);
  // The questions are written from the document that ships, with reading's own rules.
  const [written] = fake.writes;
  assert.ok(written.prompt.includes(FIRST) && written.prompt.includes(SECOND));
  assert.match(written.prompt, /au moins une question compare les deux textes/u);
  assert.match(written.prompt, /textEnglish/u);
  assert.match(written.prompt, /Distinguer les faits des opinions/u);
  // Strict schema on the document, as on the review.
  assert.equal(fake.documents[0].responseFormat?.type, "json-schema");
  assert.equal(fake.documents[0].stage ?? "document", "document");
});

test("a job asking for one text ships one text", async (t) => {
  // Every proof comes from the one text.
  const fromFirst = Array.from({ length: 7 }, (_, i) => ({ ...question(i + 1), rationale: { ...question(i + 1).rationale, evidence: [{ quote: quotes[i % 5] }] } }));
  const fake = fakeProvider({ document: () => documentReply([FIRST]), questions: () => JSON.stringify(fromFirst) });
  const id = await runJob(t, withProvider(fake.provider), { activity: activity({ readingPassageCount: 1 }) });
  const reading = asReading((await shipped(id)).exercise);
  assert.equal(reading.passages.length, 1);
  assert.equal(fake.documents.length, 1);
  assert.match(fake.writes[0].prompt, /toutes les questions portent sur ce seul texte/u);
  assert.doesNotMatch(fake.writes[0].prompt, /compare les deux textes/u);
});

for (const [name, bad, code] of [
  ["the wrong number of texts", documentReply([FIRST]), "passage_count"],
  ["a text that is too short", documentReply([FIRST, "Trop court."]), "passage_length"],
  ["a missing translation", documentReply([FIRST, SECOND]).replace(/"englishTranslation":"[^"]*"/u, '"englishTranslation":""'), "translation_missing"],
  ["a summary for a translation", documentReply([FIRST, SECOND]).replace(/"englishTranslation":"[^"]*"/u, '"englishTranslation":"A short summary."'), "translation_incomplete"],
  [
    "a translation still in French",
    documentReply([FIRST, SECOND]).replace(/"englishTranslation":"[^"]*"/u, `"englishTranslation":${JSON.stringify(FIRST)}`),
    "translation_not_english",
  ],
  ["two texts that repeat each other", documentReply([FIRST, FIRST]), "passages_not_distinct"],
  ["unreadable JSON", "{pas du json", "malformed_output"],
] as const)
  test(`${name} repairs the document, before any question is written`, async (t) => {
    const fake = fakeProvider({ document: (_request, call) => (call === 1 ? bad : documentReply()) });
    const id = await runJob(t, withProvider(fake.provider), { activity: activity() });
    assert.deepEqual(fake.order, ["document", "document", "questions", "review"]);
    assert.match(fake.documents[1].prompt, new RegExp(`ESSAI PRÉCÉDENT REJETÉ[\\s\\S]*${code}`, "u"));
    assert.equal(fake.documents[1].reasoning, "low");
    assert.ok((await shipped(id)).reviewed);
  });

test("a document that can't be fixed fails after two repairs, with no question written", async (t) => {
  const fake = fakeProvider({ document: () => documentReply([FIRST]) });
  await runJob(t, withProvider(fake.provider), { activity: activity() }, "failed");
  assert.deepEqual(fake.order, ["document", "document", "document"]);
});

test("a question the review rejects is replaced alone, and only it is read again", async (t) => {
  const replacement = question(2, "q2", "Nouvelle");
  const fake = fakeProvider({
    questions: (_request, call) => (call === 1 ? questionsReply() : JSON.stringify([replacement])),
    review: (request, call) => (call === 1 ? blocking(request.prompt, "q2") : clean(request.prompt)),
  });
  const id = await runJob(t, withProvider(fake.provider), { activity: activity() });
  assert.deepEqual(fake.order, ["document", "questions", "review", "second", "questions", "review"]);
  assert.match(fake.writes[1].prompt, /^Tu remplaces UNIQUEMENT/u);
  // A repair of one question isn't told what the whole set has to contain.
  assert.doesNotMatch(fake.writes[1].prompt, /au moins une question/u);
  assert.match(fake.writes[1].prompt, /textEnglish/u);
  assert.deepEqual(asked(fake.reviews[1].prompt), ["q2"]);
  const reading = asReading((await shipped(id)).exercise);
  const texts = reading.questions.map((q) => q.question);
  assert.equal(texts.length, 7);
  assert.ok(texts.some((text) => text.startsWith("Nouvelle")));
  assert.equal(texts.filter((text) => text.startsWith("Réponse")).length, 6);
  // The document didn't change.
  assert.equal(fake.documents.length, 1);
});

test("a question that stays bad is removed if the set keeps six, and the job says so", async (t) => {
  const fake = fakeProvider({
    questions: (_request, call) => (call === 1 ? questionsReply(7) : JSON.stringify([question(2, "q2", "Toujours")])),
    review: (request) => (asked(request.prompt).includes("q2") ? blocking(request.prompt, "q2") : clean(request.prompt)),
  });
  const id = await runJob(t, withProvider(fake.provider), { activity: activity() });
  const { exercise, defects } = await shipped(id);
  assert.equal(asReading(exercise).questions.length, 6);
  assert.ok(defects.some((defect) => defect.code === "item_dropped" && defect.path === "q2"));
  assert.equal(fake.documents.length, 1);
});

test("a set that can't keep six questions fails rather than ship a short set", async (t) => {
  const fake = fakeProvider({
    questions: (_request, call) => (call === 1 ? questionsReply(6) : JSON.stringify([question(2, "q2", "Toujours")])),
    review: (request) => (asked(request.prompt).includes("q2") ? blocking(request.prompt, "q2") : clean(request.prompt)),
  });
  await runJob(t, withProvider(fake.provider), { activity: activity() }, "failed");
  assert.equal(await readGenerationResult((await db.generationJob.findFirstOrThrow({ orderBy: { createdAt: "desc" } })).id), null);
});

test("if the review can't run, nothing ships as reviewed", async (t) => {
  const fake = fakeProvider({ review: () => "pas du JSON" });
  const id = await runJob(t, withProvider(fake.provider), { activity: activity() }, "failed");
  assert.equal(await readGenerationResult(id), null);
});

test("the depth ladder reaches the document and the questions, a rung per version worked", async (t) => {
  for (const [versions, rung] of [
    [1, /APPROFONDIR/u],
    [2, /ÉLARGIR/u],
    [3, /TRANSFÉRER/u],
    [5, /TRANSFÉRER/u],
  ] as const) {
    const fake = fakeProvider();
    await runJob(t, withProvider(fake.provider), { activity: activity(), practiced: practiced(versions, { old1: "incorrect" }) });
    assert.match(fake.documents[0].prompt, rung);
    assert.match(fake.documents[0].prompt, new RegExp(`APPROFONDISSEMENT \\(version ${versions + 1} `, "u"));
    assert.match(fake.writes[0].prompt, /Questions de cette version/u);
    assert.match(fake.writes[0].prompt, /Points manqués à retravailler/u);
    assert.match(fake.writes[0].prompt, /Pourquoi Nadia rentre-t-elle/u);
  }
});

test("with no version worked, there is no ladder", async (t) => {
  const fake = fakeProvider();
  await runJob(t, withProvider(fake.provider), { activity: activity() });
  assert.doesNotMatch(fake.documents[0].prompt, /APPROFONDISSEMENT \(version/u);
  assert.doesNotMatch(fake.writes[0].prompt, /Questions de cette version/u);
});

test("the question lines of the ladder are the ones the depth ladder writes", () => {
  const guidance = depthLadderGuidance(activity() as unknown as Activity, practiced(1, { old1: "incorrect" }) as never);
  const lines = ladderForQuestions(guidance);
  assert.match(lines, /^Questions de cette version : moins de repérage littéral/u);
  assert.match(lines, /Points manqués/u);
  assert.doesNotMatch(lines, /APPROFONDIR/u);
  assert.equal(ladderForQuestions(""), "");
});

test("a text copied from an earlier version goes back to the writer", async (t) => {
  const old = "Une bibliothèque de quartier ferme ses portes plus tard le soir pour les étudiants du lycée voisin. Les agents demandent du renfort depuis la rentrée et la direction promet une réponse avant les vacances. Les lecteurs apprécient ce changement mais regrettent les animations du samedi matin qui ont disparu cette année.";
  const earlier = { ...practiced(1)[0].exercise, passages: [{ title: "Avant", text: old, englishTranslation: english(old) }] };
  const fake = fakeProvider({ document: (_request, call) => (call === 1 ? documentReply([old, SECOND]) : documentReply()) });
  await runJob(t, withProvider(fake.provider), { activity: activity(), recent: [earlier] });
  assert.equal(fake.documents.length, 2);
  assert.match(fake.documents[1].prompt, /repeats_recent/u);
  assert.match(fake.documents[0].prompt, /PRATIQUES RÉCENTES À NE PAS RÉPÉTER : \[\{"title":"Version 0"/u);
});

test("a question copied from an earlier version is replaced alone", async (t) => {
  const copied = { ...question(3, "q3"), prompt: { text: "Pourquoi Nadia rentre-t-elle à pied maintenant ?" }, options: ["a a a a", "b b b b", "c c c c", "d d d d"] };
  copied.rationale.perOption = copied.options.map((answer) => ({ answer, why: "Le document le dit clairement ici." }));
  const earlier = {
    format: "reading",
    title: "Version 0",
    instructions: "Lisez le texte, puis répondez.",
    passages: [{ title: "Autre", text: "Un texte sans aucun rapport avec celui-ci.", englishTranslation: "Unrelated." }],
    questions: [{ id: "old1", question: copied.prompt.text, options: copied.options, correctIndex: 0 }],
    hints: [],
  };
  const list = [question(1), question(2), copied, question(4), question(5), question(6), question(7)];
  const fake = fakeProvider({ questions: (_request, call) => (call === 1 ? JSON.stringify(list) : JSON.stringify([question(3, "q3", "Nouvelle")])) });
  const id = await runJob(t, withProvider(fake.provider), { activity: activity(), recent: [earlier] });
  assert.equal(fake.writes.length, 2);
  assert.match(fake.writes[1].prompt, /repeats_recent/u);
  assert.ok(asReading((await shipped(id)).exercise).questions.some((q) => q.question.startsWith("Nouvelle")));
});

test("what the caller knows of the day reaches the writer as data", async (t) => {
  const fake = fakeProvider();
  await runJob(t, withProvider(fake.provider), { activity: activity(), context: "CONTEXTE DU FIL : le thème de la semaine est le quartier.", variant: "req-42" });
  assert.match(fake.documents[0].prompt, /CONTEXTE DU FIL : le thème de la semaine/u);
  assert.match(fake.documents[0].prompt, /VARIANTE : req-42/u);
});

test("a job input that isn't a reading activity fails instead of asking the model", async (t) => {
  const fake = fakeProvider();
  await assert.rejects(async () => {
    const id = await runJob(t, withProvider(fake.provider), { activity: activity({ skill: "listening" }) } as ReadingInput, "failed");
    await readGenerationResult(id);
    throw new Error("failed as expected");
  }, /failed as expected/u);
  assert.equal(fake.calls(), 0);
});

test("rules for a repair and for a whole set differ only by what the set must contain", () => {
  assert.match(readingQuestionRules(2, true), /compare les deux textes/u);
  assert.doesNotMatch(readingQuestionRules(2, false), /au moins une question/u);
  assert.match(readingQuestionRules(1, false), /textEnglish/u);
  // The length rule moved to the shared stage (6.5a), so it isn't said twice.
  for (const wholeSet of [true, false]) assert.doesNotMatch(readingQuestionRules(2, wholeSet), /la bonne réponse n’est pas plus longue/u);
});

test("a quote tidied while copying becomes the document's own words, and nothing else does", () => {
  const text = "Nadia prépare les devis. Elle choisit souvent le mardi à la maison, car elle a besoin de calme pour se concentrer. Marc préfère le bureau.";
  // The failure seen live: a name put in place of the text's pronoun, with a full stop.
  assert.equal(
    snapQuote("Nadia choisit souvent le mardi à la maison, car elle a besoin de calme pour se concentrer.", text),
    "choisit souvent le mardi à la maison, car elle a besoin de calme pour se concentrer",
  );
  // A good quote is left exactly as it was.
  assert.equal(snapQuote("Elle choisit souvent le mardi à la maison", text), "Elle choisit souvent le mardi à la maison");
  // Not the document's words: it stays, so the check rejects it.
  const invented = "Nadia déteste le bureau et travaille chez elle tous les jours de la semaine.";
  assert.equal(snapQuote(invented, text), invented);
  // Only half the quote is the document's: not enough to call it a copy.
  const half = "Elle choisit souvent le mardi à la maison parce que son chien aime beaucoup le jardin derrière.";
  assert.equal(snapQuote(half, text), half);
  // Too short to say anything.
  assert.equal(snapQuote("Nadia choisit souvent", text), "Nadia choisit souvent");
});

test("a reply that can't be read is left for the stage to reject", () => {
  assert.equal(tidyReply("{pas du json", FIRST), "{pas du json");
  assert.equal(tidyReply('{"autre":1}', FIRST), '{"autre":1}');
});

test("a tidied quote costs no repair call", async (t) => {
  const tidied = JSON.parse(questionsReply()) as ReturnType<typeof question>[];
  tidied[0].rationale.evidence = [{ quote: "Madame Nadia, infirmière, rentre maintenant à pied et choisit ses légumes tranquillement." }];
  const fake = fakeProvider({ questions: () => JSON.stringify(tidied) });
  const id = await runJob(t, withProvider(fake.provider), { activity: activity() });
  assert.deepEqual(fake.order, ["document", "questions", "review"]);
  const reading = asReading((await shipped(id)).exercise);
  assert.ok(reading.questions.some((q) => q.evidence === "Nadia, infirmière, rentre maintenant à pied et choisit ses légumes tranquillement"));
  // The saved row says what was replaced, and what ships doesn't.
  const row = await db.generationPart.findUniqueOrThrow({ where: { jobId_key: { jobId: id, key: "questions" } } });
  assert.match(row.outputJson ?? "", /"snappedFrom":"Madame Nadia, infirmière/u);
  assert.doesNotMatch(JSON.stringify((await shipped(id)).exercise), /snappedFrom/u);
});

// The fault seen live: the first reply numbers `v` like a question, and its repairs leave `v` out.
test("a misnumbered schema version can't fail a question or send it to repair", async (t) => {
  const numbered = (JSON.parse(questionsReply()) as ReturnType<typeof question>[]).map((item, index) => ({ ...item, v: index + 1 }));
  const fake = fakeProvider({ questions: () => JSON.stringify(numbered) });
  const id = await runJob(t, withProvider(fake.provider), { activity: activity() });
  assert.deepEqual(fake.order, ["document", "questions", "review"]);
  const reading = asReading((await shipped(id)).exercise);
  assert.equal(reading.questions.length, 7);
  // The saved row says what was corrected, and what ships doesn't.
  const row = await db.generationPart.findUniqueOrThrow({ where: { jobId_key: { jobId: id, key: "questions" } } });
  assert.match(row.outputJson ?? "", /"versionFrom":2/u);
  assert.doesNotMatch(JSON.stringify((await shipped(id)).exercise), /versionFrom/u);
});

test("a repair that leaves the schema version out still replaces the question", async (t) => {
  const { v: _version, ...withoutVersion } = question(2, "q2", "Nouvelle");
  const fake = fakeProvider({
    questions: (_request, call) => (call === 1 ? questionsReply() : JSON.stringify([withoutVersion])),
    review: (request, call) => (call === 1 ? blocking(request.prompt, "q2") : clean(request.prompt)),
  });
  const id = await runJob(t, withProvider(fake.provider), { activity: activity() });
  assert.deepEqual(fake.order, ["document", "questions", "review", "second", "questions", "review"]);
  const reading = asReading((await shipped(id)).exercise);
  assert.ok(reading.questions.some((q) => q.question.startsWith("Nouvelle")));
});

test("a repair that returns one question alone gets the same care", () => {
  const { v: _version, ...alone } = question(2, "q2");
  const [tidied] = [JSON.parse(tidyReply(JSON.stringify({ ...alone, kind: "choice" }), FIRST)) as { v: unknown; versionFrom: unknown }];
  assert.equal(tidied.v, 1);
  assert.equal(tidied.versionFrom, "missing");
});
