// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { after, afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { db } from "../src/lib/db";
import { GET, POST } from "../src/app/api/practice/diagnosis/route";
import { GET as analysisGET } from "../src/app/api/answer-analysis/route";
import { isStrictSchema } from "../src/lib/generation/providers/codex-cli";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import { ProviderAuthError, ProviderRateLimitedError } from "../src/lib/generation/providers/errors";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { ANSWER_ANALYSIS_RECIPE, QUESTIONS_AT_ONCE } from "../src/lib/generation/recipes/answer-analysis";
import {
  ANSWER_ANALYSIS_VERSION,
  answerAnalysisJsonSchema,
  answerAnalysisPrompt,
  answerAnalysisView,
  answerMaterial,
  locateQuote,
  noAnalysisReason,
  questionRevisionMaterial,
  readAnalysisReply,
  replyProblems,
  type AnswerAnalysisReply,
} from "../src/lib/quiz-diagnosis";
import type { AnalysisDocument, AnalysisQuestion } from "../src/lib/quiz/answer-analysis";
import { analyseItem } from "../src/lib/quiz/answer-analysis";
import { fromActivityQuestion, type ActivityQuestion } from "../src/lib/quiz/activity-adapter";
import { savedLearnerLevel } from "../src/lib/server/learner-level";
import { analysisReference, closeAnswerAnalysisWorker, ensureAnswerAnalysisEngine, useAnswerAnalysisProvider } from "../src/lib/server/quiz-diagnosis";

// Chunk 11.2: the analysis recipe. Fake provider only; the live sample is a separate script.

const FLAG = "FRENCHPREP_ENGINE_ANSWER_ANALYSIS";
const TEXT = "La bibliothèque ferme à dix-huit heures. Elle rouvrira lundi après les travaux.";
const documents: AnalysisDocument[] = [
  { id: "passage-0", kind: "passage", title: "Avis", blocks: [{ id: "passage-0-0", speaker: null, text: TEXT }] },
];
const dialogue: AnalysisDocument = {
  id: "dialogue",
  kind: "dialogue",
  title: null,
  blocks: [
    { id: "turn-0", speaker: "Léa", text: "Tu viens demain ?" },
    { id: "turn-1", speaker: "Marc", text: "Non, je pars à Lyon en train." },
  ],
};

const choiceItem = (id: string) =>
  fromActivityQuestion({
    id,
    question: "Quand la bibliothèque rouvre-t-elle ?",
    options: ["Lundi", "Mardi", "Samedi"],
    correctIndex: 0,
    explanation: "Le texte dit lundi.",
    responseType: "choice",
  } as unknown as ActivityQuestion);

const choice = (answer: string | null, id = "q1", number = 1) =>
  analyseItem({
    item: choiceItem(id),
    number,
    raw: { text: answer },
    graded: answer === null ? null : answer === "Lundi" ? "correct" : "incorrect",
  });
const sourced = (question: AnalysisQuestion, docs = documents): AnalysisQuestion => ({ ...question, documentIds: docs.map((doc) => doc.id) });

const wrongReply = (over: Partial<AnswerAnalysisReply> = {}): AnswerAnalysisReply => ({
  status: "explained",
  reviewReason: null,
  path: { clue: "Le texte donne une date de réouverture.", rule: "On cherche le jour nommé après rouvrira.", conclusion: "La réponse est donc lundi." },
  ifWrong: { tempting: "Mardi ressemble à un jour de reprise.", failsHere: "Le texte ne nomme pas mardi.", rightWorks: "Lundi est écrit après rouvrira." },
  ifRight: null,
  minimalChange: null,
  evidence: [{ quote: "Elle rouvrira lundi", supports: "clue" }],
  ...over,
});
const rightReply = (over: Partial<AnswerAnalysisReply> = {}): AnswerAnalysisReply => ({
  ...wrongReply(),
  ifWrong: null,
  ifRight: { reasoningHolds: "Le jour nommé après rouvrira est lundi.", trapAvoided: "Ne pas confondre avec dix-huit heures, qui est l’heure." },
  ...over,
});

// ---------- the reply and its quotes ----------

test("the reply schema is one the strict providers accept", () => {
  assert.equal(isStrictSchema(answerAnalysisJsonSchema), true);
});

test("a wrong answer needs the wrong-answer block, a right one the right-answer block", () => {
  const wrong = choice("Mardi");
  const right = choice("Lundi");
  assert.doesNotThrow(() => readAnalysisReply(wrongReply(), wrong));
  assert.throws(() => readAnalysisReply(wrongReply({ ifWrong: null }), wrong), /ifWrong/u);
  assert.doesNotThrow(() => readAnalysisReply(rightReply(), right));
  assert.throws(() => readAnalysisReply(rightReply({ ifRight: null }), right), /ifRight/u);
  assert.throws(() => readAnalysisReply({ ...wrongReply(), path: { clue: "x", rule: "y", conclusion: "z" } }, wrong));
  assert.throws(() => readAnalysisReply({ ...wrongReply(), extra: 1 }, wrong));
});

test("a question to review needs its reason and doesn't need a forced block", () => {
  const wrong = choice("Mardi");
  const review = wrongReply({ status: "question_needs_review", ifWrong: null, reviewReason: "Le texte ne tranche pas." });
  assert.equal(readAnalysisReply(review, wrong).status, "question_needs_review");
  assert.throws(() => readAnalysisReply({ ...review, reviewReason: null }, wrong));
});

test("only a quote really in the source is shown, and its offsets point at it", () => {
  const question = sourced(choice("Mardi"));
  const reply = wrongReply({
    evidence: [
      { quote: "Elle rouvrira lundi", supports: "clue" },
      { quote: "Elle rouvrira mardi", supports: "fails" }, // a changed word
      { quote: "Elle rouvrira … travaux", supports: "right" }, // cut with dots
      { quote: "bliothèque ferme", supports: "right" }, // a cut word
    ],
  });
  const view = answerAnalysisView(reply, question, documents);
  assert.deepEqual(view.evidence.map((entry) => entry.quote), ["Elle rouvrira lundi"]);
  assert.equal(view.quotesHeldBack, 3);
  const location = view.evidence[0].location;
  assert.equal(location.target, "document");
  assert.equal(TEXT.slice(location.start, location.end), "Elle rouvrira lundi");
  assert.equal(JSON.stringify(view).includes("Elle rouvrira mardi"), false);
});

test("a dialogue quote gives its turn, and a quote across two turns isn't shown", () => {
  const question = sourced(choice("Mardi"), [dialogue]);
  const found = locateQuote("je pars à Lyon", question, [dialogue]);
  assert.equal(found?.target === "document" && found.turnNumber, 2);
  assert.equal(locateQuote("Tu viens demain ? Non, je pars", question, [dialogue]), null);
});

test("quotes can sit in the question's own sentence, prompt and gap text", () => {
  const question: AnalysisQuestion = { ...choice("Mardi"), sourceText: "Il faut que tu viennes." };
  assert.equal(locateQuote("Il faut que", question, [])?.target, "sourceText");
  assert.equal(locateQuote("rouvre-t-elle", question, [])?.target, "prompt");
  const gaps: AnalysisQuestion = {
    ...question,
    body: { kind: "gaps", passage: [{ speaker: null, parts: [{ text: "Je vais " }, { gapId: "g1" }, { text: " au marché demain." }] }], gaps: [] },
  };
  assert.deepEqual(locateQuote("au marché demain", gaps, []), { target: "passage", turn: 0, part: 2, start: 1, end: 17 });
});

test("quotes can sit in an option or an element to match, and only there", () => {
  const options = choice("Mardi");
  assert.deepEqual(locateQuote("Samedi", options, []), { target: "option", index: 2, start: 0, end: 6 });
  const rows: AnalysisQuestion = { ...options, prompt: "Associez.", body: { kind: "pairs", labelTitle: "x", rows: [{ id: "a", label: "Si le propriétaire confirme", yours: "x", correct: "y", right: false }] } };
  assert.deepEqual(locateQuote("le propriétaire", rows, []), { target: "row", rowId: "a", start: 3, end: 18 });
  const classify: AnalysisQuestion = { ...rows, body: { kind: "classify", rows: [{ id: "c", label: "hier soir", yours: "x", correct: "y", right: false }] } };
  assert.equal(locateQuote("hier", classify, [])?.target, "row");
  const order: AnalysisQuestion = { ...rows, body: { kind: "order", yours: null, correct: [{ id: "o", text: "Julien signe le bail" }] } };
  assert.deepEqual(locateQuote("signe le bail", order, []), { target: "row", rowId: "o", start: 7, end: 20 });
  // The saved explanation and the learner's or the key's answer aren't sources.
  const saved: AnalysisQuestion = { ...choice("Mardi"), explanation: "Le texte dit lundi." };
  assert.equal(locateQuote("Le texte dit lundi", saved, []), null);
  const sentence: AnalysisQuestion = { ...rows, body: { kind: "sentence", yours: "Je va", expected: "Je vais", others: [], compared: true } };
  assert.equal(locateQuote("Je vais", sentence, []), null);
});

test("a whole sentence rewritten isn't a minimal change, a short form replaced is", () => {
  const sentence: AnalysisQuestion = { ...choice("Mardi"), body: { kind: "sentence", yours: "je veus que tu dormes", expected: "Je veux que tu dormes", others: [], compared: true } };
  const change = (before: string, after: string) => ({ before, after, reason: "Vouloir s’écrit avec un x." });
  assert.equal(answerAnalysisView(wrongReply({ evidence: [], minimalChange: change("je veus que tu dormes", "Je veux que tu dormes") }), sentence, []).minimalChange, null);
  assert.ok(answerAnalysisView(wrongReply({ evidence: [], minimalChange: change("veus", "veux") }), sentence, []).minimalChange);
  const short: AnalysisQuestion = { ...choice("Mardi"), body: { kind: "choice", keyMissing: false, otherAnswer: null, options: [{ text: "étaient sorti", yours: true, correct: false, reason: null }, { text: "étaient sortis", yours: false, correct: true, reason: null }] } };
  assert.ok(answerAnalysisView(wrongReply({ evidence: [], minimalChange: change("étaient sorti", "étaient sortis") }), short, []).minimalChange);
});

test("the prompt keeps evidence to the source, and says what isn't one", () => {
  const withSource = answerAnalysisPrompt(sourced(choice("Mardi")), documents);
  assert.ok(withSource.includes("passages de texteSource"));
  const without = answerAnalysisPrompt(choice("Mardi"), []);
  assert.ok(without.includes("Il n’y a pas de texte source"));
  assert.ok(without.includes("Ne cite jamais explicationEnregistrée"));
  assert.ok(without.includes("[Lacune N]"));
});

test("a minimal change must come from this answer and lead to the key", () => {
  const item = fromActivityQuestion({
    id: "t1",
    question: "Reformulez.",
    options: [],
    correctIndex: 0,
    explanation: "",
    responseType: "tiles",
    expectedAnswer: "Il faut que tu viennes",
    tokens: ["Il", "faut", "que", "tu", "viennes"],
  } as unknown as ActivityQuestion);
  const question = analyseItem({ item, number: 1, raw: { text: "Il faut que tu viens" }, graded: "incorrect" });
  const change = (before: string, after: string) => ({ before, after, reason: "Il faut que demande le subjonctif." });
  const good = wrongReply({ evidence: [], minimalChange: change("viens", "viennes") });
  assert.deepEqual(answerAnalysisView(good, question, []).minimalChange, good.minimalChange);
  assert.deepEqual(replyProblems(good, question, []), []);
  for (const bad of [change("venez", "viennes"), change("viens", "venez"), change("viens", "viens"), change("tu", "tu")]) {
    const reply = wrongReply({ evidence: [], minimalChange: bad });
    assert.equal(answerAnalysisView(reply, question, []).minimalChange, null, JSON.stringify(bad));
    assert.ok(replyProblems(reply, question, []).some((problem) => problem.code === "change_not_found"));
  }
});

test("a right answer shows no change and no wrong block, whatever the reply held", () => {
  const right = choice("Lundi");
  const view = answerAnalysisView(rightReply({ ifWrong: wrongReply().ifWrong, minimalChange: { before: "Lundi", after: "Lundi", reason: "Rien à changer ici." } }), right, []);
  assert.equal(view.ifWrong, null);
  assert.equal(view.minimalChange, null);
  // A change that would otherwise hold: the answer is right, so there's nothing to change.
  const partOf: AnalysisQuestion = { ...right, body: { kind: "sentence", yours: "Je vais", expected: "Je vais bien", others: [], compared: false } };
  assert.equal(answerAnalysisView(rightReply({ evidence: [], minimalChange: { before: "vais", after: "vais bien", reason: "Une précision de plus." } }), partOf, []).minimalChange, null);
  assert.ok(view.ifRight);
});

test("a source with no quote, or a missing quote, is worth one more try", () => {
  const question = sourced(choice("Mardi"));
  assert.deepEqual(replyProblems(wrongReply(), question, documents), []);
  assert.deepEqual(replyProblems(wrongReply({ evidence: [] }), question, documents).map((problem) => problem.code), ["no_evidence"]);
  assert.deepEqual(replyProblems(wrongReply({ evidence: [] }), choice("Mardi"), []), []);
  assert.deepEqual(replyProblems(wrongReply({ evidence: [{ quote: "invention totale", supports: "clue" }] }), question, documents).map((problem) => problem.code), ["quote_not_found"]);
});

// ---------- what is never asked of the AI ----------

test("an unrecorded choice, a repeat, a missing key or an unreadable question gets no analysis", () => {
  assert.equal(noAnalysisReason(choice(null))?.state, "not_recorded");
  assert.match(noAnalysisReason(choice(null))!.message, /pas été enregistré/u);
  const unreadable: AnalysisQuestion = { ...choice("Mardi"), body: { kind: "unreadable" }, verdict: "ungraded" };
  assert.equal(noAnalysisReason(unreadable)?.state, "unavailable");
  assert.match(noAnalysisReason(unreadable)!.message, /pas pu être relue/u);
  const repeat: AnalysisQuestion = { ...choice("Mardi"), body: { kind: "repeat", text: "Bonjour" } };
  assert.equal(noAnalysisReason(repeat)?.state, "unavailable");
  const ungraded: AnalysisQuestion = { ...choice("Mardi"), verdict: "ungraded" };
  assert.equal(noAnalysisReason(ungraded)?.state, "unavailable");
  const noKey: AnalysisQuestion = { ...choice("Mardi"), body: { kind: "choice", options: [], keyMissing: true, otherAnswer: null } };
  assert.equal(noAnalysisReason(noKey)?.state, "unavailable");
  assert.equal(noAnalysisReason(choice("Mardi")), null);
});

test("the prompt carries this answer, the key, the source and the unrecorded lines as unknown", () => {
  const prompt = answerAnalysisPrompt(sourced(choice("Mardi")), documents);
  for (const needed of ["Mardi", "Lundi", TEXT, "non fiables", "tempting", "failsHere", "rightWorks"]) assert.ok(prompt.includes(needed), needed);
  assert.ok(answerAnalysisPrompt(choice("Lundi"), []).includes("trapAvoided"));
  const gaps: AnalysisQuestion = {
    ...choice("Mardi"),
    body: {
      kind: "gaps",
      passage: [{ speaker: null, parts: [{ gapId: "g1" }] }],
      gaps: [{ id: "g1", label: "Lacune 1", options: [], yours: null, correct: "va" }],
    },
  };
  const gapPrompt = answerAnalysisPrompt(gaps, []);
  assert.ok(gapPrompt.includes('"réponseDeLApprenant":"non enregistré"'), "the unrecorded gap stays unknown");
  assert.ok(gapPrompt.includes("[Lacune 1]"));
  assert.equal(gapPrompt.includes("g1"), false);
  assert.ok(answerAnalysisPrompt(choice("Mardi"), [], "feminine").includes("féminin"));
  assert.ok(answerAnalysisPrompt(choice("Mardi"), [], null).includes("n’est pas connu"));
});

test("every format has answer and key in its prompt", () => {
  const cases: [AnalysisQuestion["body"], string[]][] = [
    [{ kind: "pairs", labelTitle: "x", rows: [{ id: "a", label: "chat", yours: "dog", correct: "cat", right: false }] }, ["chat", "dog", "cat"]],
    [{ kind: "classify", rows: [{ id: "a", label: "hier", yours: "futur", correct: "passé", right: false }] }, ["hier", "futur", "passé"]],
    [{ kind: "sentence", yours: "Je va", expected: "Je vais", others: ["J’y vais"], compared: true }, ["Je va", "Je vais", "J’y vais"]],
    [{ kind: "order", yours: [{ id: "b", text: "Ensuite", right: false }], correct: [{ id: "a", text: "D’abord" }] }, ["Ensuite", "D’abord"]],
  ];
  for (const [body, words] of cases) {
    const prompt = answerAnalysisPrompt({ ...choice("Mardi"), body }, []);
    for (const word of words) assert.ok(prompt.includes(word), `${body.kind}: ${word}`);
  }
});

// ---------- the key: this question, this answer ----------

test("the saved address follows the question and the answer, and nothing else", () => {
  const base = sourced(choice("Mardi"));
  const key = analysisReference(base, documents);
  // The same answer, in another position and another attempt.
  const rotated: AnalysisQuestion =
    base.body.kind === "choice" ? { ...base, number: 7, comment: "autre", body: { ...base.body, options: [...base.body.options].reverse() } } : base;
  assert.equal(analysisReference(rotated, documents), key);
  assert.notEqual(analysisReference(sourced(choice("Samedi")), documents), key, "another answer");
  assert.notEqual(analysisReference({ ...base, prompt: "Autre énoncé ?" }, documents), key, "another stem");
  assert.notEqual(analysisReference(base, [{ ...documents[0], blocks: [{ id: "x", speaker: null, text: "Autre texte." }] }]), key, "another document");
  const moved: AnalysisQuestion =
    base.body.kind === "choice"
      ? { ...base, body: { ...base.body, options: base.body.options.map((option) => ({ ...option, correct: option.text === "Samedi" })) } }
      : base;
  assert.notEqual(analysisReference(moved, documents), key, "another key");
  assert.deepEqual(questionRevisionMaterial(rotated, documents), questionRevisionMaterial(base, documents));
  assert.deepEqual(answerMaterial(rotated), answerMaterial(base));
  assert.ok(ANSWER_ANALYSIS_VERSION.endsWith("v4"));
});

// ---------- through the engine and the route ----------

type Reply = AnswerAnalysisReply | string | Error;
function fakeProvider(reply: (prompt: string, call: number) => Reply) {
  const calls: CompletionRequest[] = [];
  const provider = {
    id: "codex-cli",
    capabilities: {},
    status: () => ({ configured: true, available: true, model: "fake" }),
    complete: async (request: CompletionRequest) => {
      calls.push(request);
      const value = reply(request.prompt, calls.length);
      if (value instanceof Error) throw value;
      return { text: typeof value === "string" ? value : JSON.stringify(value), finish: "stop", model: "fake" };
    },
  } as unknown as GenerationProvider;
  return { provider, calls };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function settled(source: string, id: string, ms = 30_000) {
  const end = Date.now() + ms;
  for (;;) {
    const view = await (await GET(new Request(`http://local/api/practice/diagnosis?source=${source}&id=${id}`))).json();
    if (!view.working) return view;
    if (Date.now() > end) throw new Error("The job didn't end.");
    await sleep(25);
  }
}
const click = (source: string, id: string, extra: Record<string, unknown> = {}) =>
  POST(new Request("http://local/api/practice/diagnosis", { method: "POST", body: JSON.stringify({ action: "analyse", source, id, provider: "codex-cli", ...extra }) }));

const practiceIds: string[] = [];
const activityIds: string[] = [];
async function practiceAttempt(ids = ["a", "b", "c"], answers: Record<string, number | null> = { a: 1, b: 0, c: 2 }) {
  const questions = ids.map((id) => ({
    id,
    question: `Quand la bibliothèque rouvre-t-elle (${id}) ?`,
    options: ["Lundi", "Mardi", "Samedi"],
    correctIndex: 0,
    explanation: "Le texte dit lundi.",
    responseType: "choice",
  }));
  const session = await db.practiceSession.create({
    data: {
      kind: "grammar",
      status: "completed",
      completedAt: new Date(),
      questionsJson: JSON.stringify(questions),
      questionCount: ids.length,
      answers: {
        create: ids.flatMap((id) => {
          const answer = answers[id];
          return answer === null || answer === undefined ? [] : [{ questionId: id, answer, correct: answer === 0, responseText: "", revealed: false }];
        }),
      },
    } as never,
  });
  practiceIds.push(session.id);
  return session.id;
}
const startWorker = (fake: GenerationProvider) => useAnswerAnalysisProvider(fake);

beforeEach(() => {
  process.env[FLAG] = "v2";
  resetCallLimits();
});
afterEach(async () => {
  delete process.env[FLAG];
  await closeAnswerAnalysisWorker();
  await db.generationJob.deleteMany({ where: { recipe: ANSWER_ANALYSIS_RECIPE } });
  await db.practiceSession.deleteMany({ where: { reference: { startsWith: "answer-analysis:" } } });
});
after(async () => {
  await db.scheduledActivityAttempt.deleteMany({ where: { scheduleId: { in: activityIds } } });
  await db.studySchedule.deleteMany({ where: { id: { in: activityIds } } });
  await db.practiceSession.deleteMany({ where: { id: { in: practiceIds } } });
  await db.$disconnect();
});

const replyFor = (prompt: string) => (prompt.includes('"verdict":"correct"') ? rightReply({ evidence: [] }) : wrongReply({ evidence: [] }));

test("a click makes one analysis per question, saves each, and reopening costs nothing", async () => {
  const fake = fakeProvider((prompt) => replyFor(prompt));
  startWorker(fake.provider);
  const id = await practiceAttempt();
  const started = await click("practice", id);
  assert.equal(started.status, 200);
  const view = await settled("practice", id);
  assert.equal(view.counts.ready, 3);
  assert.equal(fake.calls.length, 3);
  assert.equal(fake.calls[0].responseFormat?.type, "json-schema");
  // Reopening: reading, and even a second click, make no call and no job.
  const jobs = await db.generationJob.count({ where: { recipe: ANSWER_ANALYSIS_RECIPE } });
  const again = await settled("practice", id);
  assert.deepEqual(again.questions, view.questions);
  await click("practice", id);
  await sleep(100);
  assert.equal(fake.calls.length, 3);
  assert.equal(await db.generationJob.count({ where: { recipe: ANSWER_ANALYSIS_RECIPE } }), jobs);
  // Right answers explain why the reasoning holds; wrong ones why the choice tempted.
  const byId = Object.fromEntries(view.questions.map((question: { questionId: string }) => [question.questionId, question]));
  assert.ok(byId.b.analysis.ifRight);
  assert.equal(byId.b.analysis.ifWrong, null);
  assert.ok(byId.a.analysis.ifWrong);
});

test("opening a page spends nothing, even with nothing saved", async () => {
  const fake = fakeProvider((prompt) => replyFor(prompt));
  startWorker(fake.provider);
  const id = await practiceAttempt();
  const view = await settled("practice", id);
  assert.equal(view.counts.idle, 3);
  await analysisGET(new Request(`http://local/api/answer-analysis?source=practice&id=${id}`));
  await sleep(80);
  assert.equal(fake.calls.length, 0);
  assert.equal(await db.generationJob.count({ where: { recipe: ANSWER_ANALYSIS_RECIPE } }), 0);
});

test("a failed question doesn't touch the others, and clicking again pays only for it", async () => {
  let broken = true;
  const fake = fakeProvider((prompt) => (broken && prompt.includes("(b)") ? "pas du json" : replyFor(prompt)));
  startWorker(fake.provider);
  const id = await practiceAttempt();
  await click("practice", id);
  const view = await settled("practice", id);
  const byId = Object.fromEntries(view.questions.map((question: { questionId: string }) => [question.questionId, question]));
  assert.equal(byId.a.state, "ready");
  assert.equal(byId.c.state, "ready");
  assert.equal(byId.b.state, "failed");
  assert.match(byId.b.message, /autres sont conservées/u);
  assert.equal(JSON.stringify(view).includes("pas du json"), false);
  const before = fake.calls.length;
  broken = false;
  await click("practice", id);
  const retried = await settled("practice", id);
  assert.equal(retried.counts.ready, 3);
  assert.equal(fake.calls.length, before + 1);
  assert.ok(fake.calls.at(-1)!.prompt.includes("(b)"));
});

test("a bad reply gets a repair that names the problem; after the budget only that question fails", async () => {
  const fake = fakeProvider((prompt, call) => (call === 1 ? "pas du json" : replyFor(prompt)));
  startWorker(fake.provider);
  const id = await practiceAttempt(["a"]);
  await click("practice", id);
  const view = await settled("practice", id);
  assert.equal(view.counts.ready, 1);
  assert.equal(fake.calls.length, 2);
  assert.match(fake.calls[1].prompt, /CORRECTION/u);
});

test("a quote that isn't in the source gets one try, then is held back and the analysis stands", async () => {
  const bad = wrongReply({ evidence: [{ quote: "une citation inventée", supports: "clue" }] });
  const fake = fakeProvider(() => bad);
  startWorker(fake.provider);
  const id = await practiceAttempt(["a"]);
  await click("practice", id);
  const view = await settled("practice", id);
  const { analysis, state } = view.questions[0];
  assert.equal(state, "ready");
  assert.equal(fake.calls.length, 2, "one soft repair, no more");
  assert.deepEqual(analysis.evidence, []);
  assert.equal(analysis.quotesHeldBack, 1);
  assert.equal(JSON.stringify(view).includes("une citation inventée"), false);
});

test("an unrecorded choice says so and costs nothing, while the others are analysed", async () => {
  const fake = fakeProvider((prompt) => replyFor(prompt));
  startWorker(fake.provider);
  const id = await practiceAttempt(["a", "b"], { a: 1, b: null });
  await click("practice", id);
  const view = await settled("practice", id);
  const byId = Object.fromEntries(view.questions.map((question: { questionId: string }) => [question.questionId, question]));
  assert.equal(byId.a.state, "ready");
  assert.equal(byId.b.state, "not_recorded");
  assert.match(byId.b.message, /pas été enregistré/u);
  assert.equal(fake.calls.length, 1);
});

test("a used-up account ends the job: what's saved stays and the rest can be asked again", async (t) => {
  let limit = true;
  const fake = fakeProvider((prompt) => {
    if (limit && prompt.includes("(c)")) return new ProviderRateLimitedError({ provider: "codex-cli", model: null });
    return replyFor(prompt);
  });
  startWorker(fake.provider);
  const id = await practiceAttempt();
  await click("practice", id);
  // A limit slows every later call for a while, which this test doesn't need to sit through.
  const cooldown = setInterval(resetCallLimits, 20);
  t.after(() => clearInterval(cooldown));
  const view = await settled("practice", id);
  assert.equal(view.questions.find((question: { questionId: string }) => question.questionId === "c").state, "failed");
  assert.equal(JSON.stringify(view).includes("quota"), false);
  limit = false;
  await click("practice", id);
  assert.equal((await settled("practice", id)).counts.ready, 3);
});

test("Stop ends the job, keeps what's saved and leaves the rest ready to ask", async () => {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const fake = fakeProvider((prompt) => replyFor(prompt));
  const original = fake.provider.complete;
  fake.provider.complete = async (request) => {
    if (request.prompt.includes("(z)")) {
      await Promise.race([
        gate,
        new Promise((_, reject) => request.signal?.addEventListener("abort", () => reject(request.signal!.reason), { once: true })),
      ]);
    }
    return original(request);
  };
  startWorker(fake.provider);
  const id = await practiceAttempt(["z"], { z: 1 });
  await click("practice", id);
  const end = Date.now() + 10_000;
  while (Date.now() < end) {
    const view = await (await GET(new Request(`http://local/api/practice/diagnosis?source=practice&id=${id}`))).json();
    if (view.questions[0].state === "running") break;
    await sleep(20);
  }
  const stopped = await POST(new Request("http://local/api/practice/diagnosis", { method: "POST", body: JSON.stringify({ action: "stop", source: "practice", id }) }));
  assert.equal(stopped.status, 200);
  const view = await settled("practice", id);
  release();
  assert.equal(view.questions[0].state, "idle");
  assert.equal(view.working, false);
});

test("the flag keeps the click off, and reading stays open", async () => {
  delete process.env[FLAG];
  const fake = fakeProvider((prompt) => replyFor(prompt));
  startWorker(fake.provider);
  const id = await practiceAttempt();
  const refused = await click("practice", id);
  assert.equal(refused.status, 409);
  assert.equal((await refused.json()).code, "analysis_off");
  assert.equal(await db.generationJob.count({ where: { recipe: ANSWER_ANALYSIS_RECIPE } }), 0);
  assert.equal((await GET(new Request(`http://local/api/practice/diagnosis?source=practice&id=${id}`))).status, 200);
  assert.equal(fake.calls.length, 0);
});

test("an attempt not yet corrected, or an unknown question, starts nothing and shows nothing", async () => {
  const fake = fakeProvider((prompt) => replyFor(prompt));
  startWorker(fake.provider);
  const open = await db.practiceSession.create({
    data: { kind: "grammar", status: "active", questionsJson: JSON.stringify([{ id: "a", question: "Secret ?", options: ["x", "y"], correctIndex: 0, explanation: "clé" }]), questionCount: 1 } as never,
  });
  practiceIds.push(open.id);
  const refused = await click("practice", open.id);
  assert.equal(refused.status, 409);
  assert.equal(JSON.stringify(await refused.json()).includes("Secret"), false);
  const reading = await GET(new Request(`http://local/api/practice/diagnosis?source=practice&id=${open.id}`));
  assert.equal(reading.status, 409);
  const id = await practiceAttempt();
  assert.notEqual((await click("practice", id, { questionIds: ["ailleurs"] })).status, 200);
  assert.equal(await db.generationJob.count({ where: { recipe: ANSWER_ANALYSIS_RECIPE } }), 0);
  assert.equal((await POST(new Request("http://local/api/practice/diagnosis", { method: "POST", body: JSON.stringify({ action: "analyse", source: "practice", id, provider: "manual" }) }))).status === 200, false);
});

test("a question that fails early doesn't stop the ones still waiting", async () => {
  const fake = fakeProvider((prompt) => (prompt.includes("(a)") ? "pas du json" : replyFor(prompt)));
  startWorker(fake.provider);
  const id = await practiceAttempt(["a", "b", "c", "d", "e", "f"], { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1 });
  await click("practice", id);
  const view = await settled("practice", id);
  assert.equal(view.counts.failed, 1);
  assert.equal(view.counts.ready, 5);
  assert.equal((await db.generationJob.findFirstOrThrow({ where: { recipe: ANSWER_ANALYSIS_RECIPE } })).status, "completed");
});

test("a used-up account stops the questions still waiting instead of failing each in turn", async (t) => {
  const fake = fakeProvider(() => new ProviderRateLimitedError({ provider: "codex-cli", model: null }));
  const cooldown = setInterval(resetCallLimits, 20);
  t.after(() => clearInterval(cooldown));
  startWorker(fake.provider);
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const id = await practiceAttempt(ids, Object.fromEntries(ids.map((key) => [key, 1])));
  await click("practice", id);
  const view = await settled("practice", id);
  assert.equal(view.counts.failed, 8);
  assert.equal((await db.generationJob.findFirstOrThrow({ where: { recipe: ANSWER_ANALYSIS_RECIPE } })).status, "failed");
  assert.ok(fake.calls.length < 8, `${fake.calls.length} calls`);
});

test("a reply with the right JSON but the wrong block is repaired, not saved", async () => {
  const fake = fakeProvider((_prompt, call) => (call === 1 ? wrongReply({ evidence: [], ifWrong: null }) : wrongReply({ evidence: [] })));
  startWorker(fake.provider);
  const id = await practiceAttempt(["a"]);
  await click("practice", id);
  const view = await settled("practice", id);
  assert.equal(fake.calls.length, 2);
  assert.ok(view.questions[0].analysis.ifWrong);
  assert.match(fake.calls[1].prompt, /ifWrong est obligatoire/u);
});

test("a job told about an unrecorded question still spends nothing on it", async () => {
  const fake = fakeProvider((prompt) => replyFor(prompt));
  startWorker(fake.provider);
  const id = await practiceAttempt(["a", "b"], { a: 1, b: null });
  await enqueueGenerationJob({
    owner: `answer-analysis:practice:${id}`,
    recipe: ANSWER_ANALYSIS_RECIPE,
    provider: "codex-cli",
    input: { source: "practice", id, questionIds: ["b"] },
  });
  ensureAnswerAnalysisEngine();
  const end = Date.now() + 10_000;
  while (Date.now() < end && (await db.generationJob.findFirstOrThrow({ where: { recipe: ANSWER_ANALYSIS_RECIPE } })).status !== "completed") await sleep(20);
  assert.equal((await db.generationJob.findFirstOrThrow({ where: { recipe: ANSWER_ANALYSIS_RECIPE } })).status, "completed");
  assert.equal(fake.calls.length, 0);
});

test("a job that reaches an answer saved meanwhile doesn't pay for it again", async () => {
  const fake = fakeProvider((prompt) => replyFor(prompt));
  startWorker(fake.provider);
  const id = await practiceAttempt(["a"]);
  await click("practice", id);
  await settled("practice", id);
  assert.equal(fake.calls.length, 1);
  await enqueueGenerationJob({
    owner: `answer-analysis:practice:${id}`,
    recipe: ANSWER_ANALYSIS_RECIPE,
    provider: "codex-cli",
    input: { source: "practice", id, questionIds: ["a"] },
  });
  assert.equal((await settled("practice", id)).counts.ready, 1);
  assert.equal(fake.calls.length, 1);
});

test("one question can be asked alone", async () => {
  const fake = fakeProvider((prompt) => replyFor(prompt));
  startWorker(fake.provider);
  const id = await practiceAttempt();
  await click("practice", id, { questionIds: ["b"] });
  const view = await settled("practice", id);
  assert.equal(view.counts.ready, 1);
  assert.equal(view.counts.idle, 2);
  assert.equal(fake.calls.length, 1);
});

test("no more than the set number of questions run at once", async () => {
  let running = 0;
  let most = 0;
  const fake = fakeProvider((prompt) => replyFor(prompt));
  const original = fake.provider.complete;
  fake.provider.complete = async (request) => {
    running++;
    most = Math.max(most, running);
    await sleep(40);
    running--;
    return original(request);
  };
  startWorker(fake.provider);
  const id = await practiceAttempt(["a", "b", "c", "d", "e", "f"], { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1 });
  // Rows open before their turn at the gateway, so this counts the job's own limit, not the gateway's.
  let openRows = 0;
  const watching = setInterval(() => {
    void db.generationPart.count({ where: { status: "running", key: { endsWith: ".analysis" } } }).then((count) => {
      openRows = Math.max(openRows, count);
    });
  }, 5);
  await click("practice", id);
  assert.equal((await settled("practice", id)).counts.ready, 6);
  clearInterval(watching);
  assert.ok(most > 1 && most <= QUESTIONS_AT_ONCE, `most ${most}`);
  assert.ok(openRows > 1 && openRows <= QUESTIONS_AT_ONCE, `open rows ${openRows}`);
});

// ---------- the stored shapes 11.1 reads ----------

async function activityAttempt(exercise: unknown, responses: Record<string, string>) {
  const schedule = await db.studySchedule.create({
    data: {
      title: "Analyse",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2026-11-01",
      endDate: "2026-12-01",
      profileJson: "{}",
      summaryJson: "{}",
    },
  });
  activityIds.push(schedule.id);
  const row = await db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId: schedule.id,
      activityId: "a1",
      activityJson: JSON.stringify({ id: "a1", skill: "reading", title: "Activité", minutes: 10, cefrLevel: "B1" }),
      format: "reading",
      generatedJson: JSON.stringify(exercise),
      responseJson: JSON.stringify(responses),
      feedbackJson: JSON.stringify({ answers: [] }),
      status: "completed",
      provider: "openai",
      completedAt: new Date(),
    },
  });
  return row.id;
}
const longEnough =
  " Le reste du texte décrit le quartier, ses commerces, ses rues et ses habitudes, sans rien changer aux réponses de cet exercice, afin que le passage ait bien la longueur que demande une activité de lecture enregistrée dans la base.";
const PASSAGE = `${TEXT}${longEnough}`;
const stored = (id: string, question: string, options: string[], correctIndex: number) => ({
  id,
  question,
  options,
  correctIndex,
  explanation: "La phrase du texte le dit.",
  explanationEnglish: "The text says so.",
  responseType: "choice",
  practiceFormat: "choice",
});
const r1 = stored("r1", "Quand rouvre-t-elle ?", ["Lundi", "Mardi", "Samedi", "Jeudi"], 0);
const r2 = stored("r2", "À quelle heure ferme-t-elle ?", ["À midi", "À dix-huit heures", "À neuf heures", "À vingt heures"], 1);
const fillers = ["f1", "f2", "f3"].map((id) => stored(id, `Question ${id} ?`, ["Une réponse", "Une autre", "Une troisième", "Une dernière"], 1));
const readingExercise = (questions: unknown[]) => ({
  format: "reading",
  title: "Avis",
  instructions: "Lisez bien les deux textes.",
  passages: [
    { title: "Avis", text: PASSAGE, englishTranslation: "x" },
    { title: "Autre", text: `La mairie reste fermée mardi.${longEnough}`, englishTranslation: "x" },
  ],
  questions: [...questions, ...fillers],
  hints: [],
  positionsBalanced: true,
});

test("a reading activity sends its passage, and quotes point into it", async () => {
  const fake = fakeProvider((prompt) => (prompt.includes('"verdict":"correct"') ? rightReply({ evidence: [{ quote: "ferme à dix-huit heures", supports: "clue" }] }) : wrongReply()));
  useAnswerAnalysisProvider(fake.provider);
  const id = await activityAttempt(readingExercise([r1, r2]), { r1: "Mardi", r2: "À dix-huit heures" });
  await click("activity", id);
  const view = await settled("activity", id);
  assert.equal(view.counts.ready, 2);
  assert.equal(view.counts.not_recorded, 3, "the questions left unanswered");
  assert.ok(fake.calls[0].prompt.includes(TEXT));
  const [first, second] = view.questions;
  assert.equal(first.analysis.evidence[0].location.target, "document");
  assert.equal(PASSAGE.slice(first.analysis.evidence[0].location.start, first.analysis.evidence[0].location.end), "Elle rouvrira lundi");
  assert.equal(PASSAGE.slice(second.analysis.evidence[0].location.start, second.analysis.evidence[0].location.end), "ferme à dix-huit heures");
  assert.equal(first.analysis.quotesHeldBack, 0);
});

test("the same question and answer in another attempt is free, whatever the option order", async () => {
  const fake = fakeProvider(() => wrongReply());
  useAnswerAnalysisProvider(fake.provider);
  const one = await activityAttempt(readingExercise([r1]), { r1: "Mardi" });
  await click("activity", one);
  assert.equal((await settled("activity", one)).counts.ready, 1);
  assert.equal(fake.calls.length, 1);
  const other = await activityAttempt(readingExercise([r1]), { r1: "Mardi" });
  const opened = await settled("activity", other);
  assert.equal(opened.counts.ready, 1, "ready on opening, with no click");
  assert.equal(fake.calls.length, 1);
  const third = await activityAttempt(readingExercise([r1]), { r1: "Samedi" });
  assert.equal((await settled("activity", third)).counts.idle, 1, "another answer isn't the same analysis");
});

test("a saved reply that no longer fits counts as not made, and the question can be asked again", async () => {
  const fake = fakeProvider(() => wrongReply({ evidence: [] }));
  useAnswerAnalysisProvider(fake.provider);
  const id = await practiceAttempt(["a"]);
  await click("practice", id);
  await settled("practice", id);
  await db.practiceSession.updateMany({ where: { reference: { startsWith: "answer-analysis:" } }, data: { questionsJson: "{\"status\":\"autre\"}" } });
  assert.equal((await settled("practice", id)).counts.idle, 1);
  await db.practiceSession.updateMany({ where: { reference: { startsWith: "answer-analysis:" } }, data: { questionsJson: "pas du json" } });
  assert.equal((await settled("practice", id)).counts.idle, 1);
  await click("practice", id);
  assert.equal((await settled("practice", id)).counts.ready, 1);
  assert.equal(fake.calls.length, 2);
});

test("an activity reached through its practice session is the same attempt, with the same jobs", async () => {
  const fake = fakeProvider(() => wrongReply());
  useAnswerAnalysisProvider(fake.provider);
  const id = await activityAttempt(readingExercise([r1]), { r1: "Mardi" });
  const session = await db.practiceSession.create({ data: { kind: "scheduled_activity", status: "completed", questionsJson: "[]", questionCount: 0 } });
  practiceIds.push(session.id);
  await db.scheduledActivityAttempt.update({ where: { id }, data: { practiceSessionId: session.id } });
  await click("practice", session.id);
  const view = await settled("activity", id);
  assert.equal(view.source, "activity");
  assert.equal(view.id, id);
  assert.equal(view.counts.ready, 1);
});

test("today's diagnosis keeps its request shape and its queue path", () => {
  const route = readFileSync("src/app/api/practice/diagnosis/route.ts", "utf8");
  assert.match(route, /withAIQueue\("Grammaire · Comprendre ma réponse", handler\)/u);
  assert.match(route, /!\("action" in body\)\) return legacyPost\(request\)/u);
  const handlerText = readFileSync("src/lib/server/quiz-diagnosis.ts", "utf8");
  assert.match(handlerText, /export async function explainQuizResponse/u);
});

// ---------- Chunk 11.3: the heard sentence, the learner's level, how a job ends ----------

const heardBlanks = (extra: Record<string, unknown> = {}) =>
  analyseItem({
    item: fromActivityQuestion({
      id: "heard",
      question: "Écoutez la phrase et remplissez les trous.",
      options: [],
      correctIndex: 0,
      explanation: "Le subjonctif suit il faut que.",
      responseType: "listening_gaps",
      audioText: "Il faut que nous finissions ce projet.",
      sentenceTemplate: "Il faut que nous {{b1}} ce {{b2}}.",
      blanks: [
        { id: "b1", expectedAnswer: "finissions" },
        { id: "b2", expectedAnswer: "projet" },
      ],
      ...extra,
    } as unknown as ActivityQuestion),
    number: 1,
    raw: { text: JSON.stringify([{ id: "b1", answer: "finissons" }, { id: "b2", answer: "projet" }]) },
    graded: "incorrect",
  });

const read = async (source: string, id: string) => (await GET(new Request(`http://local/api/practice/diagnosis?source=${source}&id=${id}`))).json();

test("an old heard-gaps question and a heard build keep their sentence; others have none", () => {
  assert.equal(heardBlanks().heardText, "Il faut que nous finissions ce projet.");
  const built = analyseItem({
    item: fromActivityQuestion({
      id: "b",
      question: "Reconstruisez la phrase entendue.",
      options: [],
      correctIndex: 0,
      explanation: "x",
      responseType: "tiles",
      practiceFormat: "listen_build",
      tokens: ["Il", "part"],
      expectedAnswer: "Il part",
      audioText: "Il part",
    } as unknown as ActivityQuestion),
    number: 1,
    raw: { text: "Il part" },
    graded: "correct",
  });
  assert.equal(built.heardText, "Il part");
  assert.equal(choice("Mardi").heardText, null);
});

test("the heard sentence reaches the prompt as data, is quotable, and changes the saved address", () => {
  const question = heardBlanks();
  const prompt = answerAnalysisPrompt(question, []);
  assert.match(prompt, /"phraseEntendue":"Il faut que nous finissions ce projet\."/u);
  assert.match(prompt, /elle fait foi pour juger sa réponse/u);
  assert.doesNotMatch(answerAnalysisPrompt(choice("Mardi"), []), /elle fait foi/u);
  const location = locateQuote("nous finissions ce projet", question, []);
  assert.equal(location?.target, "heardText");
  assert.notEqual(JSON.stringify(questionRevisionMaterial(question, [])), JSON.stringify(questionRevisionMaterial({ ...question, heardText: "Autre phrase." }, [])));
});

test("the prompt speaks at the level it's given, and at B1 only when there's none", () => {
  assert.match(answerAnalysisPrompt(choice("Mardi"), [], null, "A2"), /compréhensibles au niveau A2/u);
  assert.doesNotMatch(answerAnalysisPrompt(choice("Mardi"), [], null, "A2"), /niveau B1/u);
  assert.match(answerAnalysisPrompt(choice("Mardi"), []), /compréhensibles au niveau B1/u);
  assert.match(answerAnalysisPrompt(choice("Mardi"), [], null, null), /compréhensibles au niveau B1/u);
});

test("the learner's level is the active plan's, never a one-off activity's or an old plan's", async (t) => {
  const made: string[] = [];
  const schedule = async (track: string, currentLevel: string, active: boolean, createdAt: Date) => {
    const row = await db.studySchedule.create({
      data: { title: "Niveau", track, currentLevel, targetLevel: "C1", planMode: "pace", hoursPerDay: 1, startDate: "2026-11-01", endDate: "2026-12-01", profileJson: "{}", summaryJson: "{}", active, createdAt },
    });
    made.push(row.id);
  };
  t.after(() => db.studySchedule.deleteMany({ where: { id: { in: made } } }));
  await db.studySchedule.updateMany({ where: { active: true }, data: { active: false } });
  assert.equal(await savedLearnerLevel(), null);
  await schedule("learning", "A2", false, new Date("2026-11-05"));
  assert.equal(await savedLearnerLevel(), null, "an inactive plan");
  await schedule("exam", "B2", true, new Date("2026-11-01"));
  await schedule("on_demand", "A1", true, new Date("2026-11-04"));
  assert.equal(await savedLearnerLevel(), "B2", "the on-demand schedule is newer and doesn't count");
  await schedule("learning", "pas un niveau", true, new Date("2026-11-06"));
  assert.equal(await savedLearnerLevel(), null, "a stored value that isn't a level");
});

test("a click sends the plan's level to the model, and saved results stay free when the level changes", async (t) => {
  const made = await db.studySchedule.create({
    data: { title: "Niveau", track: "exam", currentLevel: "A2", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-11-01", endDate: "2026-12-01", profileJson: "{}", summaryJson: "{}", active: true },
  });
  t.after(() => db.studySchedule.delete({ where: { id: made.id } }));
  const fake = fakeProvider((prompt) => replyFor(prompt));
  startWorker(fake.provider);
  const id = await practiceAttempt(["a"]);
  await click("practice", id);
  await settled("practice", id);
  assert.match(fake.calls[0].prompt, /compréhensibles au niveau A2/u);
  const job = await db.generationJob.findFirstOrThrow({ where: { recipe: ANSWER_ANALYSIS_RECIPE } });
  assert.equal(JSON.parse(job.telemetryJson).input.learnerLevel, "A2");
  await db.studySchedule.update({ where: { id: made.id }, data: { currentLevel: "B2" } });
  const reopened = await settled("practice", id);
  assert.equal(reopened.counts.ready, 1);
  assert.equal(fake.calls.length, 1);
});

test("the reading says whether the flag is on", async () => {
  const id = await practiceAttempt(["a"]);
  assert.equal((await read("practice", id)).engineOn, true);
  delete process.env[FLAG];
  assert.equal((await read("practice", id)).engineOn, false);
});

test("a limit is said plainly and once, without the provider's words, and a later success clears it", async (t) => {
  let limited = true;
  const fake = fakeProvider((prompt) => (limited ? new ProviderRateLimitedError({ provider: "codex-cli", model: null }) : replyFor(prompt)));
  const cooldown = setInterval(resetCallLimits, 20);
  t.after(() => clearInterval(cooldown));
  startWorker(fake.provider);
  const id = await practiceAttempt(["a", "b"]);
  await click("practice", id);
  const view = await settled("practice", id);
  assert.equal(view.ended?.kind, "limit");
  assert.match(view.ended?.message ?? "", /limite d’utilisation/u);
  assert.doesNotMatch(JSON.stringify(view), /Provider|quota|connection in IA/u);
  assert.equal(view.questions[0].message, view.ended?.message);
  limited = false;
  await click("practice", id);
  const after = await settled("practice", id);
  assert.equal(after.ended, null);
  assert.equal(after.counts.ready, 2);
});

test("a question that fails alone ends nothing: there's no job-wide message", async () => {
  const fake = fakeProvider((prompt) => (prompt.includes("(a)") ? "pas du json" : replyFor(prompt)));
  startWorker(fake.provider);
  const id = await practiceAttempt(["a", "b"]);
  await click("practice", id);
  const view = await settled("practice", id);
  assert.equal(view.counts.failed, 1);
  assert.equal(view.ended, null);
  assert.match(view.questions.find((question: { state: string }) => question.state === "failed")?.message ?? "", /Réessayez/u);
});

for (const [code, kind, words] of [
  ["turn_wait_limit", "busy", /occupé trop longtemps/u],
  ["deadline", "deadline", /dépassé le temps/u],
] as const)
  test(`a job ended by ${code} says so`, async () => {
    const id = await practiceAttempt(["a"]);
    const jobId = await enqueueGenerationJob({
      owner: `answer-analysis:practice:${id}`,
      recipe: ANSWER_ANALYSIS_RECIPE,
      provider: "codex-cli",
      input: { source: "practice", id, questionIds: ["a"] },
    });
    const row = await db.generationJob.findUniqueOrThrow({ where: { id: jobId } });
    await db.generationJob.update({
      where: { id: jobId },
      data: { status: "failed", telemetryJson: JSON.stringify({ ...JSON.parse(row.telemetryJson), error: { code, message: "x" } }) },
    });
    const view = await read("practice", id);
    assert.equal(view.ended?.kind, kind);
    assert.match(view.ended?.message ?? "", words);
    assert.equal(view.counts.failed, 1);
  });

test("a refused sign-in ends the job and says to reconnect, in French, spending nothing more", async () => {
  const fake = fakeProvider(() => new ProviderAuthError("Sign in to Codex again; it refused this account.", { provider: "codex-cli", model: null }));
  startWorker(fake.provider);
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const id = await practiceAttempt(ids, Object.fromEntries(ids.map((key) => [key, 1])));
  await click("practice", id);
  const view = await settled("practice", id);
  assert.equal(view.ended?.kind, "sign_in");
  assert.match(view.ended?.message ?? "", /Reconnectez-la dans IA et réglages/u);
  assert.doesNotMatch(JSON.stringify(view), /Sign in/u);
  assert.equal(view.counts.failed, 8);
  assert.ok(fake.calls.length < 8, `${fake.calls.length} calls`);
});

test("a question still failed after a later job went fine doesn't bring back a job-wide limit", async (t) => {
  let limited = true;
  const fake = fakeProvider((prompt) => (limited ? new ProviderRateLimitedError({ provider: "codex-cli", model: null }) : replyFor(prompt)));
  const cooldown = setInterval(resetCallLimits, 20);
  t.after(() => clearInterval(cooldown));
  startWorker(fake.provider);
  const id = await practiceAttempt(["a", "b"]);
  await click("practice", id);
  assert.equal((await settled("practice", id)).ended?.kind, "limit");
  limited = false;
  await click("practice", id, { questionIds: ["a"] });
  const view = await settled("practice", id);
  assert.equal(view.counts.ready, 1);
  assert.equal(view.counts.failed, 1);
  assert.equal(view.ended, null);
});
