// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { afterEach, after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { changeAIQueue, listAIQueueJobs } from "../src/lib/ai/request-queue";
import { compileGenerationRecipe, readGenerationResult, validateRecipe, type GenerationRecipe } from "../src/lib/generation/engine";
import { engineFor, engineFlagName } from "../src/lib/generation/flags";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { lessonQuizRecipe, lessonQuizInput } from "../src/lib/generation/recipes/lesson-quiz";
import { PRACTICE_RECIPE, practiceDocument, practiceInputSchema, practiceRecipe, type PracticeInput, type PracticeResult } from "../src/lib/generation/recipes/practice-questions";
import type { QuestionsResult } from "../src/lib/generation/recipes/questions";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import {
  essentialQuestionFrom,
  lessonQuizRows,
  revisionQuestionFrom,
  vocabularyExerciseFrom,
  wordQuizFrom,
} from "../src/lib/quiz/generator-adapters";
import { isPracticeChoiceFormat } from "../src/lib/quiz/practice-format";
import type { QuizItem } from "../src/lib/quiz/schema";
import { closeQuizEngine, quizEngineOn, useQuizRecipe } from "../src/lib/server/quiz-engine";
import { LESSON_QUIZ_RECIPE } from "../src/lib/generation/recipes/lesson-quiz";
import { POST as lessonQuizRoute } from "../src/app/api/quiz/generate/route";
import { POST as wordQuizRoute } from "../src/app/api/vocabulary/quiz/route";
import { POST as exerciseRoute } from "../src/app/api/vocabulary/exercise/route";
import { startRevision } from "../src/lib/revision";
import { createEssentialQuestions, ESSENTIAL_TOPICS } from "../src/lib/vocabulary-essentials";

// Chunk 6.8: the remaining quiz generators on the engine, behind the `quiz` flag. Fake provider only;
// the live run is scripts/live-eval-quiz-generators.mts.

const FLAG = engineFlagName("quiz");
const flagOn = () => (process.env[FLAG] = "v2");
const flagOff = () => delete process.env[FLAG];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string | (() => string), check: () => Promise<unknown> | unknown, ms = 20_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${typeof label === "function" ? label() : label}`);
}

afterEach(() => {
  flagOff();
  resetCallLimits();
});
after(async () => {
  await closeQuizEngine();
});

// ---------- replies the stage and the practice recipe accept ----------

const LESSON =
  "Le marché du quartier ouvre désormais à seize heures le jeudi. La mairie explique que les habitants qui travaillent ne pouvaient jamais y aller. Nadia, infirmière, rentre maintenant à pied et achète ses légumes avant le dîner. Une marchande de fruits s’inquiète pour sa clientèle fidèle depuis ce changement. La municipalité promet un petit bilan dans trois mois.";
const lessonQuotes = LESSON.split(/(?<=\.)\s+/u);

type Reply = Record<string, unknown>;
function lessonQuestion(index: number, overrides: Reply = {}): Reply {
  const options = [`Réponse juste ${index}`, `Réponse fausse A${index}`, `Réponse fausse B${index}`, `Réponse fausse C${index}`];
  return {
    v: 1,
    id: `q${index}`,
    kind: "choice",
    prompt: { text: `Question ${index} sur un point précis du texte ?`, textEnglish: `Question ${index}?` },
    options,
    correctIndex: 0,
    rationale: {
      whyCorrect: `Le texte le dit clairement au point ${index}.`,
      perOption: options.map((answer, i) => ({ answer, why: i === 0 ? `Cette option correspond au texte (${index}).` : `Cette option contredit le texte (${index}).` })),
      evidence: [{ quote: lessonQuotes[index % lessonQuotes.length] }],
    },
    targets: { skill: index === 2 ? "inference" : "detail" },
    ...overrides,
  };
}
const lessonReply = (count: number, patch: (index: number) => Reply = () => ({})) =>
  JSON.stringify(Array.from({ length: count }, (_, i) => lessonQuestion(i + 1, patch(i + 1))));

const VOCAB_REF = "emménager : to move in.\nDéfinition : s’installer dans un nouveau logement.\nContexte : Nous allons emménager en mars dans un petit appartement.";
const GRAMMAR_REF = "Le passé composé : on le forme avec avoir ou être et le participe passé.\nExemple : Hier, nous avons visité l’appartement.";
const refQuotes = ["s’installer dans un nouveau logement", "Nous allons emménager en mars", "on le forme avec avoir ou être et le participe passé", "Hier, nous avons visité l’appartement", "to move in"];
const TYPES = ["phrase_completion", "word_choice", "connector_choice", "form_selection", "best_reply", "contextual_meaning"];

function practiceQuestion(index: number, target: string, overrides: Reply = {}, type = TYPES[(index - 1) % TYPES.length]): Reply {
  const options = [`Choix juste ${index}`, `Choix faux A${index}`, `Choix faux B${index}`, `Choix faux C${index}`];
  return {
    v: 1,
    id: `q${index}`,
    target,
    kind: "choice",
    prompt: { text: `Dans cette situation numéro ${index}, quelle réponse convient ?`, textEnglish: `In situation ${index}, which answer fits?` },
    options,
    optionsEnglish: options.map((option) => `${option} (EN)`),
    correctIndex: 0,
    rationale: {
      whyCorrect: `La référence l’explique au point ${index}.`,
      whyCorrectEnglish: `The reference explains point ${index}.`,
      perOption: options.map((answer, i) => ({ answer, why: i === 0 ? `Cette option correspond à la référence (${index}).` : `Cette option ne correspond pas à la référence (${index}).` })),
      evidence: [{ quote: refQuotes[index % refQuotes.length] }],
    },
    targets: { questionType: type },
    ...overrides,
  };
}
const practiceReply = (count: number, targets: string[], patch: (index: number) => Reply = () => ({})) =>
  JSON.stringify(Array.from({ length: count }, (_, i) => practiceQuestion(i + 1, targets[i % targets.length], patch(i + 1))));

const revisionInput = (extra: Partial<PracticeInput> = {}): PracticeInput => ({
  flavor: "revision",
  level: "B1",
  count: 5,
  targets: [
    { id: "w1", kind: "vocabulary", title: "emménager", reference: VOCAB_REF },
    { id: "g1", kind: "grammar", title: "Le passé composé", reference: GRAMMAR_REF },
  ],
  quota: { vocabulary: 3, grammar: 2 },
  ...extra,
});
const wordQuizInput = (extra: Partial<PracticeInput> = {}): PracticeInput => ({
  flavor: "word-quiz",
  level: "B1",
  count: 1,
  targets: [{ id: "word", kind: "word", title: "emménager", reference: VOCAB_REF }],
  avoid: [],
  ...extra,
});

// ---------- a fake provider that tells the calls apart ----------

const isReview = (request: CompletionRequest) => request.prompt.startsWith("Tu relis");
const isSecondLook = (request: CompletionRequest) => request.prompt.startsWith("Un premier relecteur");
const isRepair = (request: CompletionRequest) => request.prompt.startsWith("Tu remplaces UNIQUEMENT");
const asked = (prompt: string) => [...new Set([...prompt.matchAll(/^(q\d+) \(choice\) :/gmu)].map((match) => match[1]))];
const solvedAll = (prompt: string) => asked(prompt).map((id) => ({ id, answer: 0, quote: "emménager" }));
const clean = (prompt: string) => JSON.stringify({ solved: solvedAll(prompt), findings: [] });
const finding = (prompt: string, id: string, code: string, severity = "blocking") =>
  JSON.stringify({ solved: solvedAll(prompt), findings: [{ id, code, severity, quote: "emménager", reason: "Le document n’en parle pas." }] });
const confirmAll = (prompt: string) =>
  JSON.stringify({ verdicts: [...prompt.matchAll(/^(\d+)\. q\d+,/gmu)].map((match) => ({ index: Number(match[1]), confirmed: true, reason: "Vérifié." })) });

type Replies = {
  questions?: (request: CompletionRequest, call: number) => string;
  review?: (request: CompletionRequest, call: number) => string;
};
function fakeProvider({ questions, review }: Replies = {}) {
  const writes: CompletionRequest[] = [];
  const reviews: CompletionRequest[] = [];
  const seconds: CompletionRequest[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      if (request.prompt.startsWith("Tu es un élève malin")) return { text: JSON.stringify({ moves: [] }), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } } as never; // the guess test finds no clue
      let text: string;
      if (isSecondLook(request)) {
        seconds.push(request);
        text = confirmAll(request.prompt);
      } else if (isReview(request)) {
        reviews.push(request);
        text = (review ?? ((asking) => clean(asking.prompt)))(request, reviews.length);
      } else {
        writes.push(request);
        text = (questions ?? (() => "[]"))(request, writes.length);
      }
      return { text, finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, writes, reviews, seconds, calls: () => writes.length + reviews.length + seconds.length };
}

const withProvider = (recipe: GenerationRecipe, provider: GenerationProvider): GenerationRecipe => ({
  ...recipe,
  name: `${recipe.name}-test-${Math.random().toString(36).slice(2)}`,
  provider,
});

async function runJob(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, input: unknown, expected = "completed") {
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
const practiceShipped = async (id: string) => (await readGenerationResult(id))!.value as PracticeResult;
const lessonShipped = async (id: string) => (await readGenerationResult(id))!.value as QuestionsResult;
const failedMessage = async (id: string) => (await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson;

// ---------- the flag and which requests it covers ----------

test("the quiz flag stays on legacy by default and only a v2 flag moves it", () => {
  assert.equal(engineFor("quiz", {}), "legacy");
  assert.equal(engineFor("quiz", { [FLAG]: "v2" }), "v2");
  assert.equal(engineFor("quiz", { [FLAG]: "nonsense" }), "legacy");
  assert.equal(quizEngineOn("codex-cli"), false);
});

test("the engine takes automatic providers only: a pasted reply and manual stay on the old code", () => {
  flagOn();
  assert.equal(quizEngineOn("codex-cli"), true);
  assert.equal(quizEngineOn("manual"), false);
  assert.equal(quizEngineOn("codex-cli", "{\"questions\":[]}"), false);
});

test("only plain choice is a format the engine writes", () => {
  assert.equal(isPracticeChoiceFormat("choice"), true);
  assert.equal(isPracticeChoiceFormat("multiple_choice"), true);
  for (const format of [undefined, "", "mixed", "typed_gap", "matching", "choice,matching", "sentence_builder", "conversation_gaps"])
    assert.equal(isPracticeChoiceFormat(format), false, String(format));
});

// ---------- the adapters ----------

function choiceItem(overrides: Partial<Extract<QuizItem, { kind: "choice" }>> = {}): QuizItem {
  const options = ["Un", "Deux", "Trois", "Quatre"];
  return {
    v: 1,
    id: "q1",
    kind: "choice",
    prompt: { text: "Quelle est la bonne réponse ?", textEnglish: "Which is right?" },
    options,
    optionsEnglish: ["One", "Two", "Three", "Four"],
    correctIndex: 2,
    rationale: {
      whyCorrect: "Parce que trois.",
      whyCorrectEnglish: "Because three.",
      perOption: [
        { answer: "Un", why: "Faux : un." },
        { answer: "deux", why: "Faux : deux." },
        { answer: "Trois", why: "Juste : trois." },
        { answer: "Quatre", why: "Faux : quatre." },
      ],
      evidence: [{ quote: "le texte dit trois" }],
    },
    targets: { skill: "inference", questionType: "best_reply" },
    ...overrides,
  };
}

test("a lesson quiz row has the shape the old path saved", () => {
  const [row] = lessonQuizRows([choiceItem()], "B2", () => "id-1");
  assert.deepEqual(row, {
    id: "id-1",
    questionFrench: "Quelle est la bonne réponse ?",
    questionEnglish: "Which is right?",
    optionA: "Un",
    optionB: "Deux",
    optionC: "Trois",
    optionD: "Quatre",
    correctOption: "C",
    targetSkill: "inference",
    cefrLevel: "B2",
    explanation: "Parce que trois.\n\n« le texte dit trois »",
    distractorNotes: JSON.stringify({ A: "Faux : un.", B: "Faux : deux.", C: "Juste : trois.", D: "Faux : quatre." }),
  });
});

test("a lesson quiz row falls back on a known skill and level, and refuses a question that isn't one of four", () => {
  const [row] = lessonQuizRows([choiceItem({ targets: { skill: "made-up" } })], "Z9", () => "x");
  assert.equal(row.targetSkill, "detail");
  assert.equal(row.cefrLevel, "B1");
  assert.throws(() => lessonQuizRows([choiceItem({ options: ["a", "b", "c"] })], "B1"), /quatre options/);
  assert.throws(() => lessonQuizRows([{ ...choiceItem(), kind: "repeat", audioText: "x" } as unknown as QuizItem], "B1"), /quatre options/);
});

test("Révision and Essentials questions keep the fields their screens read", () => {
  const revision = revisionQuestionFrom(choiceItem(), { id: "w1", kind: "vocabulary", title: "emménager", level: "B1" }, () => "u1");
  assert.equal(revision.id, "vocabulary-u1");
  assert.equal(revision.responseType, "choice");
  assert.equal(revision.wordId, "w1");
  assert.equal(revision.topicId, undefined);
  assert.equal(revision.expectedAnswer, "Trois");
  assert.equal(revision.sourceId, "w1");
  assert.deepEqual(revision.optionsEnglish, ["One", "Two", "Three", "Four"]);
  const grammar = revisionQuestionFrom(choiceItem(), { id: "g1", kind: "grammar", title: "Le passé composé" }, () => "u2");
  assert.equal(grammar.topicId, "g1");
  assert.equal(grammar.topicTitle, "Le passé composé");
  assert.equal(grammar.wordId, undefined);
  const essential = essentialQuestionFrom(choiceItem(), { id: "nombres", title: "Nombres", level: "A1" }, 3, () => "u3");
  assert.equal(essential.id, "essential-nombres-3-u3");
  assert.equal(essential.kind, "essentials");
  assert.equal(essential.topicTitle, "Nombres");
  assert.equal(essential.correctIndex, 2);
});

test("a word quiz and a vocabulary exercise keep their reply shapes", () => {
  assert.deepEqual(wordQuizFrom(choiceItem()), {
    questionType: "best_reply",
    question: "Quelle est la bonne réponse ?",
    options: ["Un", "Deux", "Trois", "Quatre"],
    correctIndex: 2,
    explanation: "Parce que trois.",
  });
  const exercise = vocabularyExerciseFrom(choiceItem(), "connector", { title: "emménager" });
  assert.equal(exercise.type, "connector");
  assert.equal(exercise.answer, "Trois");
  assert.equal(exercise.answerEnglish, "Three");
  assert.deepEqual(exercise.choices[0], { french: "Un", english: "One" });
  assert.equal(exercise.targetWord, "emménager");
  assert.equal(exercise.hint, "");
});

// ---------- the recipes ----------

test("the practice recipe can't compile without the AI review", () => {
  const withoutReview: GenerationRecipe = { ...practiceRecipe, parts: practiceRecipe.parts.filter((part) => part.key !== "review") };
  assert.throws(() => validateRecipe(withoutReview), /requires the audit/);
  validateRecipe(practiceRecipe);
  validateRecipe(lessonQuizRecipe);
});

test("a lesson quiz: the lesson is the document, the stage and its review run, and the count is exact", async (t) => {
  const fake = fakeProvider({ questions: () => lessonReply(6) });
  const id = await runJob(t, withProvider(lessonQuizRecipe, fake.provider), lessonQuizInput({ title: "Le marché", text: LESSON, level: "B1", count: 6, avoid: ["Une ancienne question ?"] }));
  const result = await lessonShipped(id);
  assert.equal(result.items.length, 6);
  assert.equal(result.reviewed, true);
  assert.equal(fake.writes.length, 1);
  assert.equal(fake.reviews.length, 1);
  assert.match(fake.writes[0].prompt, /Une ancienne question \?/u, "earlier questions are to be avoided");
  assert.match(fake.writes[0].prompt, /de 6 à 6 questions/u);
  assert.deepEqual(lessonQuizRows(result.items, "B1").map((row) => row.correctOption).sort(), lessonQuizRows(result.items, "B1").map((row) => row.correctOption).sort());
});

test("a lesson quiz repairs a wrong version number the model wrote, with no extra call", async (t) => {
  const fake = fakeProvider({ questions: () => lessonReply(6, (index) => ({ v: index + 1 })) });
  const id = await runJob(t, withProvider(lessonQuizRecipe, fake.provider), lessonQuizInput({ title: "Le marché", text: LESSON, level: "B1", count: 6, avoid: [] }));
  assert.equal((await lessonShipped(id)).items.length, 6);
  assert.equal(fake.writes.length, 1);
});

test("a lesson quiz whose evidence isn't in the lesson is sent back, and only that question", async (t) => {
  const fake = fakeProvider({
    questions: (request, call) =>
      call === 1
        ? lessonReply(6, (index) => (index === 4 ? { rationale: { ...(lessonQuestion(4).rationale as Reply), evidence: [{ quote: "une phrase qui n’est pas dans la leçon" }] } } : {}))
        : JSON.stringify([lessonQuestion(4)]),
  });
  const id = await runJob(t, withProvider(lessonQuizRecipe, fake.provider), lessonQuizInput({ title: "Le marché", text: LESSON, level: "B1", count: 6, avoid: [] }));
  assert.equal((await lessonShipped(id)).items.length, 6);
  assert.equal(fake.writes.length, 2);
  assert.ok(isRepair(fake.writes[1]), "the second call is the one-question repair");
});

test("a lesson quiz that can't keep its count fails rather than ship fewer questions", async (t) => {
  const fake = fakeProvider({ questions: () => lessonReply(4) });
  const id = await runJob(t, withProvider(lessonQuizRecipe, fake.provider), lessonQuizInput({ title: "Le marché", text: LESSON, level: "B1", count: 6, avoid: [] }), "failed");
  assert.match(await failedMessage(id), /question_count|nombre|questions/u);
});

test("a word quiz is one question, checked, read once and returned with its reference's quote", async (t) => {
  const fake = fakeProvider({ questions: () => practiceReply(1, ["word"], () => ({}), ) });
  const id = await runJob(t, withProvider(practiceRecipe, fake.provider), wordQuizInput());
  const result = await practiceShipped(id);
  assert.equal(result.items.length, 1);
  assert.equal(result.reviewed, true);
  assert.equal(fake.calls(), 2, "one write, one review");
  assert.equal(result.targetOf.q1, "word");
  assert.match(fake.writes[0].prompt, /emménager/u);
  assert.match(fake.writes[0].prompt, /Aucune réponse à saisir/u);
  assert.equal(wordQuizFrom(result.items[0]).options.length, 4);
});

test("a single-reference job sets the target itself: a model that names the word instead costs no repair", async (t) => {
  const fake = fakeProvider({ questions: () => practiceReply(1, ["emménager"], () => ({})) });
  const id = await runJob(t, withProvider(practiceRecipe, fake.provider), wordQuizInput());
  const result = await practiceShipped(id);
  assert.equal(result.targetOf.q1, "word");
  assert.equal(fake.calls(), 2, "one write and one review, no repair for the target");
});

test("practice questions are click-only: a typed or sorting kind is sent back, and nothing typed ships", async (t) => {
  for (const kind of ["legacyTyped", "build", "match"]) {
    const fake = fakeProvider({
      questions: (request, call) =>
        call === 1 ? practiceReply(1, ["word"], () => ({ kind })) : isRepair(request) ? practiceReply(1, ["word"]) : practiceReply(1, ["word"]),
    });
    const id = await runJob(t, withProvider(practiceRecipe, fake.provider), wordQuizInput());
    const result = await practiceShipped(id);
    assert.ok(result.items.every((item) => item.kind === "choice"), kind);
    assert.ok(fake.writes.length >= 2, `${kind} cost a repair`);
  }
});

test("a question with no English is sent back where the screen shows English, and not for a word quiz", async (t) => {
  const noEnglish = (index: number): Reply => ({ prompt: { text: `Dans cette situation numéro ${index}, quelle réponse convient ?` }, optionsEnglish: undefined, targets: { questionType: "blank" } });
  const exerciseFake = fakeProvider({ questions: (request, call) => (call === 1 ? practiceReply(1, ["w0"], noEnglish) : practiceReply(1, ["w0"], () => ({ targets: { questionType: "blank" } }))) });
  const exerciseInput: PracticeInput = { flavor: "exercise", level: "B1", count: 1, exerciseType: "blank", targets: [{ id: "w0", kind: "word", title: "emménager", reference: VOCAB_REF }] };
  await runJob(t, withProvider(practiceRecipe, exerciseFake.provider), exerciseInput);
  assert.ok(exerciseFake.writes.length >= 2, "the exercise needs English");
  const wordFake = fakeProvider({ questions: () => practiceReply(1, ["word"], (index) => ({ ...noEnglish(index), targets: { questionType: "phrase_completion" } })) });
  await runJob(t, withProvider(practiceRecipe, wordFake.provider), wordQuizInput());
  assert.equal(wordFake.writes.length, 1, "the word quiz never had English");
});

test("a question must name one of the references it rests on", async (t) => {
  const fake = fakeProvider({
    questions: (request, call) =>
      call === 1 ? practiceReply(5, ["w1", "g1", "w1", "g1", "w1"], (index) => (index === 3 ? { target: "x9" } : {})) : isRepair(request) ? JSON.stringify([practiceQuestion(3, "w1")]) : practiceReply(5, ["w1", "g1", "w1", "g1", "w1"]),
  });
  const id = await runJob(t, withProvider(practiceRecipe, fake.provider), revisionInput());
  const result = await practiceShipped(id);
  assert.ok(Object.values(result.targetOf).every((target) => ["w1", "g1"].includes(target)));
  assert.ok(fake.writes.length >= 2);
});

test("Révision: the split between words and grammar is exact, and so is the count", async (t) => {
  const good = practiceReply(5, ["w1", "g1", "w1", "g1", "w1"]);
  const fake = fakeProvider({ questions: (request, call) => (call === 1 ? practiceReply(5, ["w1", "w1", "w1", "w1", "g1"]) : good) });
  const id = await runJob(t, withProvider(practiceRecipe, fake.provider), revisionInput());
  const result = await practiceShipped(id);
  const counts = Object.values(result.targetOf).reduce<Record<string, number>>((all, target) => ({ ...all, [target]: (all[target] ?? 0) + 1 }), {});
  assert.deepEqual(counts, { w1: 3, g1: 2 });
  assert.equal(fake.writes.length, 2, "the wrong split cost one repair");
  assert.match(fake.writes[1].prompt, /wrong_split/u);
});

test("Révision: a set that is one kind of question repeated is sent back", async (t) => {
  const same = JSON.stringify(Array.from({ length: 5 }, (_, i) => practiceQuestion(i + 1, i % 2 ? "g1" : "w1", {}, "word_choice")));
  const fake = fakeProvider({ questions: (request, call) => (call === 1 ? same : practiceReply(5, ["w1", "g1", "w1", "g1", "w1"])) });
  const id = await runJob(t, withProvider(practiceRecipe, fake.provider), revisionInput({ quota: { vocabulary: 3, grammar: 2 } }));
  assert.equal(fake.writes.length, 2);
  assert.match(fake.writes[1].prompt, /types_too_alike/u);
  assert.equal((await practiceShipped(id)).items.length, 5);
});

test("practice questions: a quote that isn't in the references is sent back as one question", async (t) => {
  const fake = fakeProvider({
    questions: (request, call) =>
      call === 1
        ? practiceReply(5, ["w1", "g1", "w1", "g1", "w1"], (index) => (index === 2 ? { rationale: { ...(practiceQuestion(2, "g1").rationale as Reply), evidence: [{ quote: "une phrase inventée par le modèle" }] } } : {}))
        : JSON.stringify([practiceQuestion(2, "g1")]),
  });
  const id = await runJob(t, withProvider(practiceRecipe, fake.provider), revisionInput());
  assert.equal((await practiceShipped(id)).items.length, 5);
  assert.equal(fake.writes.length, 2);
  assert.ok(isRepair(fake.writes[1]));
  assert.ok(!fake.writes[1].prompt.includes("Choix juste 1"), "the questions that stay are not sent again");
});

test("practice questions: a question the review blocks is replaced alone, and the review reads it again", async (t) => {
  const fake = fakeProvider({
    questions: (request, call) => (call === 1 ? practiceReply(5, ["w1", "g1", "w1", "g1", "w1"]) : JSON.stringify([practiceQuestion(3, "w1")])),
    review: (request, call) => (call === 1 ? finding(request.prompt, "q3", "second_answer") : clean(request.prompt)),
  });
  const id = await runJob(t, withProvider(practiceRecipe, fake.provider), revisionInput());
  assert.equal((await practiceShipped(id)).items.length, 5);
  assert.equal(fake.writes.length, 2);
  assert.equal(fake.reviews.length, 2);
});

test("on a practice question a leak finding is a note, not a block, as for word quizzes", async (t) => {
  const fake = fakeProvider({ questions: () => practiceReply(1, ["word"]), review: (request) => finding(request.prompt, "q1", "answer_leak") });
  const id = await runJob(t, withProvider(practiceRecipe, fake.provider), wordQuizInput());
  assert.equal((await practiceShipped(id)).items.length, 1);
  assert.equal(fake.writes.length, 1, "no repair for a leak");
});

test("on a practice question any other blocking finding still blocks", async (t) => {
  const fake = fakeProvider({
    questions: (request, call) => practiceReply(1, ["word"]),
    review: (request, call) => (call === 1 ? finding(request.prompt, "q1", "wrong_key") : clean(request.prompt)),
  });
  await runJob(t, withProvider(practiceRecipe, fake.provider), wordQuizInput());
  assert.ok(fake.writes.length >= 2, "the wrong key cost a repair");
});

test("answer positions are chosen by the app, once, and spread over the set", async (t) => {
  const fake = fakeProvider({ questions: () => practiceReply(8, ["w1", "g1"], () => ({}), ) });
  const id = await runJob(t, withProvider(practiceRecipe, fake.provider), revisionInput({ count: 8, quota: { vocabulary: 4, grammar: 4 } }));
  const result = await practiceShipped(id);
  assert.equal(result.items.length, 8);
  assert.deepEqual(result.positions, [2, 2, 2, 2]);
  const key = (item: QuizItem) => (item.kind === "choice" ? item.options[item.correctIndex] : "");
  assert.ok(result.items.every((item) => /^Choix juste/u.test(key(item))), "the key moved with its answer");
  assert.ok(result.items.every((item) => item.kind === "choice" && item.optionsEnglish?.[item.correctIndex] === `${key(item)} (EN)`), "the English moved with it");
});

test("the practice document is the references, and a quote can only come from them", () => {
  const document = practiceDocument(practiceInputSchema.parse(revisionInput()));
  assert.equal(document.kind, "reading");
  assert.equal(document.passages.length, 3);
  assert.match(document.passages[1].text, /emménager/u);
  assert.throws(() => practiceInputSchema.parse({ ...revisionInput(), count: 0 }));
  assert.throws(() => practiceInputSchema.parse({ ...revisionInput(), targets: [] }));
});

// ---------- the five generators, end to end through their own routes and functions ----------

const useFake = (recipe: GenerationRecipe, provider: GenerationProvider) => useQuizRecipe({ ...recipe, provider });
const generationJobCount = () => db.generationJob.count({ where: { owner: "quiz-generators" } });
const post = (url: string, body: unknown) => new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

async function makeLesson(rawText = LESSON) {
  return db.lesson.create({ data: { title: "Le marché du jeudi", sourceType: "text", rawText, cefrLevel: "B1" } });
}

test("/api/quiz/generate on the engine saves the old shape and the session still opens", async () => {
  flagOn();
  const fake = fakeProvider({ questions: () => lessonReply(6) });
  useFake(lessonQuizRecipe, fake.provider);
  const lesson = await makeLesson();
  const before = await generationJobCount();
  const response = await lessonQuizRoute(post("/api/quiz/generate", { lessonId: lesson.id, provider: "codex-cli", questionCount: 6 }));
  assert.equal(response.status, 200, await response.clone().text());
  const body = (await response.json()) as { sessionId: string; questions: { id: string; questionFrench: string; optionA: string; correctOption?: string }[] };
  assert.equal(body.questions.length, 6);
  assert.equal(body.questions[0].correctOption, undefined, "the answer is not sent to the learner");
  assert.equal(await generationJobCount(), before + 1);
  const session = await db.practiceSession.findUniqueOrThrow({ where: { id: body.sessionId } });
  assert.equal(session.kind, "lesson_quiz");
  assert.equal(session.questionCount, 6);
  const saved = JSON.parse(session.questionsJson) as Record<string, unknown>[];
  for (const row of saved)
    assert.deepEqual(Object.keys(row).sort(), ["cefrLevel", "correctOption", "distractorNotes", "explanation", "id", "optionA", "optionB", "optionC", "optionD", "questionEnglish", "questionFrench", "targetSkill"]);
  assert.ok(saved.every((row) => typeof row.distractorNotes === "string" && JSON.parse(row.distractorNotes as string).A !== undefined));
});

test("/api/quiz/generate on legacy makes no job and a manual provider is still refused", async () => {
  const lesson = await makeLesson();
  const before = await generationJobCount();
  const legacy = await lessonQuizRoute(post("/api/quiz/generate", { lessonId: lesson.id, provider: "codex-cli", questionCount: 6 }));
  assert.notEqual(legacy.status, 200, "the old generator needs a real provider, which tests don't have");
  assert.equal(await generationJobCount(), before);
  flagOn();
  const manual = await lessonQuizRoute(post("/api/quiz/generate", { lessonId: lesson.id, provider: "manual", questionCount: 6 }));
  assert.equal(manual.status, 400);
  assert.equal(await generationJobCount(), before);
});

test("/api/vocabulary/quiz on the engine keeps its reply shape, and uses the saved card when there is one", async () => {
  flagOn();
  await db.vocabularyItem.create({ data: { french: "emménager", english: "to move in", definitionFrench: "s’installer dans un nouveau logement", contextSentence: "Nous allons emménager en mars dans un petit appartement.", saved: true } });
  const fake = fakeProvider({ questions: () => practiceReply(1, ["word"]) });
  useFake(practiceRecipe, fake.provider);
  const response = await wordQuizRoute(post("/api/vocabulary/quiz", { word: "emménager", level: "B1", provider: "codex-cli", previousQuestion: "Une question d’avant ?" }));
  assert.equal(response.status, 200, await response.clone().text());
  const { quiz } = (await response.json()) as { quiz: Record<string, unknown> };
  assert.deepEqual(Object.keys(quiz).sort(), ["correctIndex", "explanation", "options", "question", "questionType"]);
  assert.equal((quiz.options as string[]).length, 4);
  assert.match(fake.writes[0].prompt, /Une question d’avant \?/u);
  assert.match(fake.writes[0].prompt, /s’installer dans un nouveau logement/u, "the saved card is the reference");
});

test("/api/vocabulary/exercise: a one-of-four type goes to the engine, any other type keeps the old generator", async () => {
  flagOn();
  const fake = fakeProvider({ questions: () => practiceReply(1, ["w0"], () => ({ targets: { questionType: "connector" } })) });
  useFake(practiceRecipe, fake.provider);
  await db.vocabularyItem.create({ data: { french: "emménager", english: "to move in", definitionFrench: "s’installer dans un nouveau logement", contextSentence: "Nous allons emménager en mars dans un petit appartement.", saved: true } });
  const before = await generationJobCount();
  const response = await exerciseRoute(post("/api/vocabulary/exercise", { action: "generate", provider: "codex-cli", type: "connector", source: "saved", level: "B1", previous: ["Avant ?"] }));
  assert.equal(response.status, 200, await response.clone().text());
  const { exercise } = (await response.json()) as { exercise: { type: string; choices: { french: string; english: string }[]; answer: string; targetWord: string } };
  assert.equal(exercise.type, "connector");
  assert.equal(exercise.choices.length, 4);
  assert.ok(exercise.choices.some((choice) => choice.french === exercise.answer));
  assert.equal(exercise.targetWord, "emménager");
  assert.equal(await generationJobCount(), before + 1);
  assert.match(fake.writes[0].prompt, /Avant \?/u);
  // A type the questions stage can't write: no job, whatever the flag says.
  const listen = await exerciseRoute(post("/api/vocabulary/exercise", { action: "generate", provider: "codex-cli", type: "matching", source: "saved", level: "B1" }));
  assert.notEqual(listen.status, 200, "the old generator needs a real provider");
  assert.equal(await generationJobCount(), before + 1);
  // A pasted reply and manual stay on the old code too.
  const manual = await exerciseRoute(post("/api/vocabulary/exercise", { action: "generate", provider: "manual", type: "connector", source: "saved", level: "B1" }));
  assert.match(JSON.stringify(await manual.json()), /prompt/u);
  assert.equal(await generationJobCount(), before + 1);
});

test("Essentials on the engine: the mini-course is the reference and the questions keep their shape", async () => {
  flagOn();
  const topic = ESSENTIAL_TOPICS[0];
  const fake = fakeProvider({
    questions: (request) => {
      const quote = topic.lessonFrench.split(/(?<=\.)\s+/u)[0];
      return JSON.stringify(
        Array.from({ length: 5 }, (_, i) => practiceQuestion(i + 1, topic.id, { rationale: { ...(practiceQuestion(i + 1, topic.id).rationale as Reply), evidence: [{ quote }] } })),
      );
    },
  });
  useFake(practiceRecipe, fake.provider);
  const made = await createEssentialQuestions(topic, 5, "codex-cli");
  const questions = made.questions ?? [];
  assert.equal(questions.length, 5);
  assert.ok(questions.every((question) => question.kind === "essentials" && question.topicId === topic.id && question.options.length === 4 && question.id.startsWith(`essential-${topic.id}-`)));
  assert.match(fake.writes[0].prompt, new RegExp(topic.title.slice(0, 10), "u"));
  // Manual still returns the prompt for the old flow.
  const manual = await createEssentialQuestions(topic, 5, "manual");
  assert.ok("prompt" in manual);
});

test("Révision on the engine: plain choice goes to the engine and 'Formats variés' stays on the old generator", async () => {
  flagOn();
  const fake = fakeProvider({ questions: () => practiceReply(5, ["recent-g"]) });
  useFake(practiceRecipe, fake.provider);
  const topic = (await import("../src/lib/grammar-topics")).GRAMMAR_TOPICS[0];
  const reference = topic.title;
  void reference;
  const grammarFake = fakeProvider({
    questions: () =>
      JSON.stringify(
        Array.from({ length: 5 }, (_, i) => practiceQuestion(i + 1, topic.id, { rationale: { ...(practiceQuestion(i + 1, topic.id).rationale as Reply), evidence: [{ quote: topic.title }] } })),
      ),
  });
  useFake(practiceRecipe, grammarFake.provider);
  const before = await generationJobCount();
  await db.practiceSession.deleteMany({ where: { reference: "revision", status: "in_progress" } });
  const result = await startRevision({ mode: "grammar", targetMode: "count", targetValue: 5, includeOtherSaved: false, topicIds: [topic.id], provider: "codex-cli", practiceFormat: "choice" });
  assert.ok("session" in result, JSON.stringify(result).slice(0, 300));
  if (!("session" in result)) return;
  assert.equal(result.session.questionCount, 5);
  assert.equal(await generationJobCount(), before + 1);
  await db.practiceSession.deleteMany({ where: { reference: "revision", status: "in_progress" } });
  // "Formats variés": the old generator, which needs a real provider.
  await assert.rejects(() => startRevision({ mode: "grammar", targetMode: "count", targetValue: 5, includeOtherSaved: false, topicIds: [topic.id], provider: "codex-cli" }));
  assert.equal(await generationJobCount(), before + 1);
});

test("Révision with the flag on and a manual provider still hands back the prompt", async () => {
  flagOn();
  const topic = (await import("../src/lib/grammar-topics")).GRAMMAR_TOPICS[0];
  await db.practiceSession.deleteMany({ where: { reference: "revision", status: "in_progress" } });
  const before = await generationJobCount();
  const result = await startRevision({ mode: "grammar", targetMode: "count", targetValue: 5, includeOtherSaved: false, topicIds: [topic.id], provider: "manual", practiceFormat: "choice" });
  assert.ok("prompt" in result);
  assert.equal(await generationJobCount(), before);
});

test("revision accepts tile questions without multiple-choice translations", async () => {
  const topic = (await import("../src/lib/grammar-topics")).GRAMMAR_TOPICS[0];
  const sentences = ["Je pars demain.", "Tu rentres tôt.", "Elle arrive lundi.", "Nous sortons ensemble.", "Vous travaillez ici."];
  const result = await startRevision({
    mode: "grammar",
    targetMode: "count",
    targetValue: 5,
    includeOtherSaved: false,
    topicIds: [topic.id],
    provider: "manual",
    practiceFormat: "sentence_builder",
    response: JSON.stringify({
      questions: sentences.map((sentence, index) => ({
        id: `build-${index}`,
        kind: "grammar",
        sourceId: topic.id,
        questionType: "sentence_order",
        practiceFormat: "sentence_builder",
        responseType: "tiles",
        question: "Remettez les mots dans l’ordre.",
        questionEnglish: "Put the words in order.",
        options: [],
        optionsEnglish: [],
        correctIndex: 0,
        explanation: "Le verbe précède le complément.",
        tokens: sentence.split(" ").reverse(),
        expectedAnswer: sentence,
      })),
    }),
  });
  assert.ok("session" in result);
  try {
    assert.equal(result.session.questionCount, 5);
  } finally {
    await db.practiceSession.delete({ where: { id: result.session.id } });
  }
});

test("an engine request that the job can't finish says so in French and keeps nothing", async () => {
  flagOn();
  const fake = fakeProvider({ questions: () => "ceci n’est pas du JSON" });
  useFake(lessonQuizRecipe, fake.provider);
  const lesson = await makeLesson();
  const sessionsBefore = await db.practiceSession.count({ where: { kind: "lesson_quiz", reference: lesson.id } });
  const response = await lessonQuizRoute(post("/api/quiz/generate", { lessonId: lesson.id, provider: "codex-cli", questionCount: 6 }));
  assert.notEqual(response.status, 200);
  const { error } = (await response.json()) as { error: string };
  assert.ok(error && !/stack|at \w+\.|TypeError/u.test(error), error);
  assert.equal(await db.practiceSession.count({ where: { kind: "lesson_quiz", reference: lesson.id } }), sessionsBefore);
});

test("old saved quizzes still open: a legacy lesson_quiz row reads as it did", async () => {
  const lesson = await makeLesson();
  const legacyRow = { id: "old-1", questionFrench: "Ancienne question ?", questionEnglish: "", optionA: "a", optionB: "b", optionC: "c", optionD: "d", correctOption: "B", targetSkill: "detail", cefrLevel: "B1", explanation: "Parce que.\n\n« un passage »", distractorNotes: JSON.stringify({ A: "", B: "", C: "", D: "" }) };
  await db.practiceSession.create({ data: { kind: "lesson_quiz", reference: lesson.id, questionsJson: JSON.stringify([legacyRow]), metaJson: JSON.stringify({ generated: true, provider: "gemini", title: lesson.title }), questionCount: 1, searchText: lesson.title } });
  flagOn();
  const fake = fakeProvider({ questions: () => lessonReply(6) });
  useFake(lessonQuizRecipe, fake.provider);
  const response = await lessonQuizRoute(post("/api/quiz/generate", { lessonId: lesson.id, provider: "codex-cli", questionCount: 6 }));
  assert.equal(response.status, 200);
  assert.match(fake.writes[0].prompt, /Ancienne question \?/u, "the old set's questions are avoided by the new one");
  const rows = await db.practiceSession.findMany({ where: { kind: "lesson_quiz", reference: lesson.id }, orderBy: { createdAt: "asc" } });
  assert.deepEqual(JSON.parse(rows[0].questionsJson), [legacyRow], "the old row is untouched");
});

test("a practice question that can't be repaired fails the job rather than ship fewer than were asked for", async (t) => {
  const fake = fakeProvider({
    questions: (request) => (isRepair(request) ? JSON.stringify([practiceQuestion(3, "w1")]) : practiceReply(5, ["w1", "g1", "w1", "g1", "w1"])),
    review: (request) => finding(request.prompt, "q3", "wrong_key"),
  });
  const id = await runJob(t, withProvider(practiceRecipe, fake.provider), revisionInput(), "failed");
  assert.equal((await readGenerationResult(id)) === null || !(await readGenerationResult(id))?.value, true, "nothing shipped");
});

/** A provider whose writing call waits to be released or aborted. */
function gatedProvider() {
  const fake = fakeProvider({ questions: () => lessonReply(6) });
  const started = { writes: 0 };
  let release!: () => void;
  const opened = new Promise<void>((resolve) => (release = resolve));
  const inner = fake.provider.complete.bind(fake.provider);
  const provider: GenerationProvider = {
    ...fake.provider,
    async complete(request) {
      if (request.prompt.startsWith("Tu es un élève malin")) return { text: JSON.stringify({ moves: [] }), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } } as never; // the guess test finds no clue
      if (!isReview(request) && !isSecondLook(request)) started.writes++;
      if (!isReview(request) && !isSecondLook(request))
        await Promise.race([opened, new Promise((_, reject) => request.signal?.addEventListener("abort", () => reject(new Error("aborted"))))]);
      return inner(request);
    },
  };
  return { fake, provider, release, started };
}

test("Stop on the queue row stops the job, saves no session, and says it was stopped", async () => {
  flagOn();
  const gate = gatedProvider();
  useFake(lessonQuizRecipe, gate.provider);
  const lesson = await makeLesson();
  const sessions = () => db.practiceSession.count({ where: { kind: "lesson_quiz", reference: lesson.id } });
  const running = lessonQuizRoute(post("/api/quiz/generate", { lessonId: lesson.id, provider: "codex-cli", questionCount: 6 }));
  await waitFor("the question call", () => gate.started.writes === 1);
  const row = (await listAIQueueJobs()).find((job) => job.label === "Quiz" && job.status === "processing")!;
  await changeAIQueue("stop", row.id);
  const response = await running;
  assert.notEqual(response.status, 200);
  assert.equal(await sessions(), 0);
  const job = await db.generationJob.findFirstOrThrow({ where: { owner: "quiz-generators", recipe: LESSON_QUIZ_RECIPE }, orderBy: { createdAt: "desc" } });
  // Stopped before the held call is let go, so a late finish can't be what ends the job.
  let last = "";
  await waitFor(() => `job stopped (last status: ${last})`, async () => (last = (await db.generationJob.findUniqueOrThrow({ where: { id: job.id } })).status) === "stopped");
  gate.release();
  await sleep(300);
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id: job.id } })).status, "stopped", "releasing the held call doesn't finish a stopped job");
});

test("pause on the queue row holds the job with no further call, and resume finishes it", async () => {
  flagOn();
  const gate = gatedProvider();
  useFake(lessonQuizRecipe, gate.provider);
  const lesson = await makeLesson();
  const running = lessonQuizRoute(post("/api/quiz/generate", { lessonId: lesson.id, provider: "codex-cli", questionCount: 6 }));
  await waitFor("the question call", () => gate.started.writes === 1);
  const row = (await listAIQueueJobs()).find((job) => job.label === "Quiz" && job.status === "processing")!;
  await changeAIQueue("pause", row.id);
  const jobOf = () => db.generationJob.findFirstOrThrow({ where: { owner: "quiz-generators", recipe: LESSON_QUIZ_RECIPE }, orderBy: { createdAt: "desc" } });
  await waitFor("job pausing", async () => ["pausing", "paused"].includes((await jobOf()).status));
  gate.release();
  await waitFor("job paused", async () => (await jobOf()).status === "paused");
  await sleep(300);
  assert.equal(gate.fake.reviews.length, 0, "no review call while paused");
  await changeAIQueue("resume", row.id);
  const response = await running;
  assert.equal(response.status, 200, await response.clone().text());
});

void PRACTICE_RECIPE;
void LESSON_QUIZ_RECIPE;
