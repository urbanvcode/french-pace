// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  answerBody,
  answerOfRow,
  dialogueLines,
  firstOpenIndex,
  gradesAtOnce,
  isRevealed,
  missedCount,
  readRevisionView,
  revealedAnswer,
  revisionIsAnswered,
  revisionKeyAnswer,
  revisionSection,
  toRevisionQuizQuestion,
  turnedOver,
  type PublicRevisionQuestion,
} from "../src/components/flashcards/revision-quiz";
import { createQuizSession } from "../src/components/quiz-system/quiz-session";
import { db } from "../src/lib/db";
import { loadAnswerAnalysis } from "../src/lib/server/answer-analysis";
import {
  abandonRevision,
  answerRevision,
  finishRevision,
  getRevisionSession,
  revisionSessionView,
  startRevision,
  type RevisionQuestion,
} from "../src/lib/revision";

const choice = (id: string, extra: Partial<RevisionQuestion> = {}) =>
  ({
    id,
    kind: "vocabulary",
    responseType: "choice",
    title: "un logement",
    question: `A : Où habitez-vous ? B : Dans ___ (${id})`,
    options: ["un logement", "une logique", "un loisir", "une longueur"],
    correctIndex: 0,
    explanation: "On habite un logement.",
    ...extra,
  }) as RevisionQuestion;
const card = (id: string, extra: Partial<RevisionQuestion> = {}) =>
  ({
    id,
    kind: "flashcards",
    responseType: "flashcard",
    title: "aller",
    question: "aller",
    front: "aller",
    back: "to go",
    contextSentence: "Nous allons partir.",
    notes: "Irrégulier.",
    options: [],
    correctIndex: -1,
    explanation: "",
    ...extra,
  }) as RevisionQuestion;
const typed = (id: string, extra: Partial<RevisionQuestion> = {}) =>
  ({ ...choice(id), responseType: "text", options: [], expectedAnswer: "Il tombe de la pluie.", ...extra }) as RevisionQuestion;
const matching = (id: string) =>
  ({
    ...choice(id),
    responseType: "matching",
    options: [],
    pairs: [
      { left: "un chat", right: "a cat" },
      { left: "un chien", right: "a dog" },
      { left: "un loup", right: "a wolf" },
    ],
  }) as RevisionQuestion;
const conversation = (id: string) =>
  ({
    ...choice(id),
    responseType: "conversation",
    options: [],
    turns: [{ speaker: "A", french: "Tu viens {{g}} ?", english: "Are you coming {{g}}?" }],
    gaps: [{ id: "g", options: ["demain", "hier"], correctIndex: 0 }],
  }) as RevisionQuestion;

async function seed(kind: string, questions: RevisionQuestion[]) {
  return db.practiceSession.create({
    data: {
      kind,
      reference: "revision",
      status: "in_progress",
      questionsJson: JSON.stringify(questions),
      metaJson: JSON.stringify({ mode: kind }),
      questionCount: questions.length,
    },
  });
}
const done = async (id: string) => {
  await db.practiceSession.deleteMany({ where: { id } });
};
const viewOf = async (id: string) => JSON.parse(JSON.stringify(await revisionSessionView(id)));

// The conversions

const publicOf = (extra: Partial<PublicRevisionQuestion>) =>
  ({
    id: "q",
    kind: "vocabulary",
    responseType: "choice",
    question: "Une question ?",
    options: ["un", "deux", "trois", "quatre"],
    answer: null,
    ...extra,
  }) as PublicRevisionQuestion;

test("each stored form becomes the shell's question, and anything unknown can only be read", () => {
  assert.equal(toRevisionQuizQuestion(publicOf({}), 0).kind, "choice");
  assert.equal(toRevisionQuizQuestion(publicOf({ responseType: "flashcard", front: "aller", back: "to go", options: [] }), 0).kind, "flashcard");
  assert.equal(toRevisionQuizQuestion(publicOf({ responseType: "tiles", tokens: ["a"], options: [] }), 0).kind, "build");
  assert.equal(toRevisionQuizQuestion(publicOf({ responseType: "matching", matchLeft: ["a"], matchRight: ["b"], options: [] }), 0).kind, "match");
  assert.equal(toRevisionQuizQuestion(publicOf({ responseType: "conversation", turns: [], gaps: [], options: [] }), 0).kind, "gapText");
  assert.equal(toRevisionQuizQuestion(publicOf({ responseType: "repeat", audioText: "a", options: [] }), 0).kind, "repeat");
  for (const type of ["text", "listening_gaps", "recall", "unheard-of"])
    assert.equal(toRevisionQuizQuestion(publicOf({ responseType: type, options: [] }), 0).kind, "legacyTyped", type);
});

test("the quiet line names the subject, level and kind once", () => {
  assert.equal(revisionSection(publicOf({ cefrLevel: "B1", questionType: "word_choice" })), "Vocabulaire en contexte · B1 · Choisir le mot juste");
  assert.equal(revisionSection(publicOf({ kind: "grammar", topicTitle: "Le subjonctif" })), "Le subjonctif");
  assert.equal(revisionSection(publicOf({ kind: "grammar" })), "Grammaire");
  assert.equal(revisionSection(publicOf({ kind: "essentials" })), "Essentiels");
  assert.equal(revisionSection(publicOf({ kind: "flashcards" })), "Carte mémoire");
  assert.equal(revisionSection(publicOf({ questionType: "unknown" })), "Vocabulaire en contexte");
});

test("two speakers on one line are put on two", () => {
  assert.equal(dialogueLines("A : Bonjour. B : Salut."), "A : Bonjour.\nB : Salut.");
  const question = toRevisionQuizQuestion(publicOf({ question: "A : Bonjour. B : Salut." }), 0);
  assert.equal(question.kind === "choice" && question.prompt.text, "A : Bonjour.\nB : Salut.");
});

test("what each answer sends is what the old screen sent", () => {
  const questionOf = (extra: Partial<PublicRevisionQuestion>) => toRevisionQuizQuestion(publicOf(extra), 0);
  assert.deepEqual(answerBody(questionOf({}), 2), { answer: 2 });
  assert.deepEqual(answerBody(questionOf({}), revealedAnswer), { reveal: true });
  assert.deepEqual(answerBody(questionOf({ responseType: "flashcard", options: [] }), 3), { answer: 3 });
  assert.deepEqual(answerBody(questionOf({ responseType: "tiles", tokens: ["je", "viens"], options: [] }), [1, 0]), { responseText: "viens je" });
  assert.deepEqual(answerBody(questionOf({ responseType: "repeat", audioText: "a", options: [] }), true), { responseText: "repeated" });
  assert.deepEqual(answerBody(questionOf({ responseType: "text", options: [] }), "x"), { reveal: true });
});

test("a stored answer reads back, and a revealed one stays revealed", () => {
  const row = { correct: false, revealed: false, responseText: null, selected: -1 };
  const pick = toRevisionQuizQuestion(publicOf({}), 0);
  assert.equal(answerOfRow(pick, { ...row, selected: 2 }), 2);
  assert.equal(answerOfRow(pick, { ...row, responseText: "trois" }), 2);
  assert.ok(isRevealed(answerOfRow(pick, { ...row, revealed: true })));
  const cardQuestion = toRevisionQuizQuestion(publicOf({ responseType: "flashcard", options: [] }), 0);
  assert.equal(answerOfRow(cardQuestion, { ...row, selected: 1 }), 1);
  const old = toRevisionQuizQuestion(publicOf({ responseType: "text", options: [] }), 0);
  assert.equal(answerOfRow(old, { ...row, responseText: "Il pleut." }), "Il pleut.");
});

test("what counts as answered, what grades at once, and what numbers do", () => {
  const pick = toRevisionQuizQuestion(publicOf({}), 0);
  const cardQuestion = toRevisionQuizQuestion(publicOf({ responseType: "flashcard", options: [] }), 0);
  const build = toRevisionQuizQuestion(publicOf({ responseType: "tiles", tokens: ["a", "b"], options: [] }), 0);
  const old = toRevisionQuizQuestion(publicOf({ responseType: "text", options: [] }), 0);
  assert.equal(revisionIsAnswered(pick, undefined), false);
  assert.equal(revisionIsAnswered(pick, 0), true);
  assert.equal(revisionIsAnswered(pick, revealedAnswer), true);
  assert.equal(revisionIsAnswered(cardQuestion, turnedOver), false);
  assert.equal(revisionIsAnswered(cardQuestion, 0), true);
  assert.equal(revisionIsAnswered(old, undefined), true);
  assert.equal(gradesAtOnce(pick, 1), true);
  assert.equal(gradesAtOnce(cardQuestion, turnedOver), false);
  assert.equal(gradesAtOnce(cardQuestion, 1), true);
  assert.equal(gradesAtOnce(build, [0]), false);
  assert.equal(gradesAtOnce(build, revealedAnswer), true);
  assert.equal(revisionKeyAnswer(pick, 2, undefined), 1);
  assert.equal(revisionKeyAnswer(pick, 5, undefined), undefined);
  assert.equal(revisionKeyAnswer(cardQuestion, 2, undefined), undefined);
  assert.equal(revisionKeyAnswer(cardQuestion, 2, turnedOver), 1);
  assert.equal(revisionKeyAnswer(cardQuestion, 5, turnedOver), undefined);
  assert.equal(revisionKeyAnswer(build, 1, undefined), undefined);
});

test("reopening goes to the first open question, and what's kept can't pass for a checked answer", () => {
  const answered = { selected: 0, responseText: null, correct: true, revealed: false };
  const questions = [publicOf({ id: "a", answer: answered }), publicOf({ id: "b" }), publicOf({ id: "c" })];
  assert.equal(firstOpenIndex(questions), 1);
  assert.equal(firstOpenIndex([publicOf({ id: "a", answer: answered }), publicOf({ id: "b", answer: answered })]), 1);
  const kept = readRevisionView(JSON.stringify({ flags: ["a", "gone", 3], answers: { a: 2, b: 1, gone: 0 } }), questions);
  assert.deepEqual(kept.flags, ["a"]);
  assert.deepEqual(kept.answers, { b: 1 });
  assert.deepEqual(readRevisionView("{not json", questions), { flags: [], answers: {} });
  assert.deepEqual(readRevisionView(null, questions), { flags: [], answers: {} });
});

test("only a wrong answer that can still be clicked is offered again, and never on cards", () => {
  const wrong = { selected: 1, responseText: null, correct: false, revealed: false };
  const stored = [publicOf({ id: "a", answer: wrong }), publicOf({ id: "b", responseType: "text", options: [], answer: wrong }), publicOf({ id: "c" })];
  const questions = stored.map(toRevisionQuizQuestion);
  assert.equal(missedCount({ kind: "vocabulary", questions: stored }, questions), 1);
  assert.equal(missedCount({ kind: "flashcards", questions: stored }, questions), 0);
});

// The two additions to the shell's rules

const immediate = (extra: object) => {
  const graded: string[] = [];
  const session = createQuizSession<{ id: string; kind: string }, number, { verdict: "correct" }, null>({
    mode: "practice-immediate",
    adapter: {
      load: async () => ({ questions: [{ id: "a", kind: "pick" }, { id: "b", kind: "built" }] }),
      save: async () => {},
      grade: async ({ questionId }) => {
        graded.push(questionId);
        return { verdict: "correct" };
      },
      finish: async () => ({ result: null }),
    },
    ...extra,
  });
  return { session, graded };
};
const turn = () => new Promise((resolve) => setTimeout(resolve));

test("an answer that grades at once does, once; any other waits for its check", async () => {
  const { session, graded } = immediate({ checkOnAnswer: (question: { kind: string }) => question.kind === "pick" });
  await session.load();
  session.answer("a", 1);
  session.answer("a", 1);
  await turn();
  assert.deepEqual(graded, ["a"]);
  session.moveTo(1);
  session.answer("b", 1);
  await turn();
  assert.deepEqual(graded, ["a"]);
  assert.equal(session.getState().grades.b, undefined);
});

test("with no checkOnAnswer, nothing grades by itself", async () => {
  const { session, graded } = immediate({});
  await session.load();
  session.answer("a", 1);
  await turn();
  assert.deepEqual(graded, []);
});

test("another try can be allowed question by question", async () => {
  const { session } = immediate({ retryable: (question: { kind: string }) => question.kind === "built" });
  await session.load();
  session.answer("a", 1);
  await session.check();
  assert.equal(session.mayRetry({ id: "a", kind: "pick" }), false);
  session.tryAgain("a");
  assert.ok(session.getState().grades.a, "stays graded");
  session.moveTo(1);
  session.answer("b", 1);
  await session.check();
  assert.equal(session.mayRetry({ id: "b", kind: "built" }), true);
  session.tryAgain("b");
  assert.equal(session.getState().grades.b, undefined);
});

// The server

test("no key before an answer, and a grade with its key right after", async () => {
  const session = await seed("vocabulary", [choice("q1"), matching("m"), conversation("c")]);
  const before = JSON.stringify(await getRevisionSession(session.id, true));
  for (const key of ["correctIndex", "expectedAnswer", "explanation", "On habite", '"pairs"'])
    assert.ok(!before.includes(key), key);
  const reply = await answerRevision({ sessionId: session.id, questionId: "q1", answer: 1 });
  assert.deepEqual(reply.grade.verdict, "incorrect");
  assert.equal((reply.grade as { correctIndex?: number }).correctIndex, 0);
  assert.equal(reply.grade.why, "On habite un logement.");
  const view = await getRevisionSession(session.id, true);
  assert.deepEqual(view.questions[0].answer?.grade, reply.grade);
  assert.equal(view.questions[1].answer, null);
  assert.ok(!JSON.stringify(view.questions[1]).includes('"pairs"'));
  await done(session.id);
});

test("each format's grade carries what its renderer needs", async () => {
  const session = await seed("vocabulary", [matching("m"), conversation("c"), { ...choice("t"), responseType: "tiles", options: [], tokens: ["je", "viens"], expectedAnswer: "je viens" } as RevisionQuestion]);
  const pairs = JSON.stringify([{ left: "un chat", right: "a dog" }, { left: "un chien", right: "a cat" }, { left: "un loup", right: "a wolf" }]);
  const m = await answerRevision({ sessionId: session.id, questionId: "m", responseText: pairs });
  assert.equal(m.grade.verdict, "incorrect");
  assert.equal((m.grade as { pairs?: unknown[] }).pairs?.length, 3);
  const c = await answerRevision({ sessionId: session.id, questionId: "c", responseText: JSON.stringify([{ id: "g", answer: "demain" }]) });
  assert.equal(c.grade.verdict, "correct");
  assert.deepEqual((c.grade as { correct?: unknown }).correct, { g: 0 });
  const t = await answerRevision({ sessionId: session.id, questionId: "t", responseText: "je viens" });
  assert.equal(t.grade.verdict, "correct");
  assert.equal((t.grade as { answer?: string }).answer, "je viens");
  await done(session.id);
});

test("a match's mix is the same every time a session opens", async () => {
  const session = await seed("vocabulary", [matching("m")]);
  const mixes: (string[] | undefined)[] = [];
  for (let run = 0; run < 12; run++) mixes.push(((await getRevisionSession(session.id, true)).questions[0] as { matchRight?: string[] }).matchRight);
  assert.ok(mixes.every((mix) => JSON.stringify(mix) === JSON.stringify(mixes[0])));
  assert.notDeepEqual(mixes[0], ["a cat", "a dog", "a wolf"]);
  await done(session.id);
});

test("a card's back is there to turn over to, before any rating", async () => {
  const session = await seed("flashcards", [card("c")]);
  const question = (await getRevisionSession(session.id, true)).questions[0] as { back?: string; contextSentence?: string; notes?: string };
  assert.equal(question.back, "to go");
  assert.equal(question.contextSentence, "Nous allons partir.");
  assert.equal(question.notes, "Irrégulier.");
  await done(session.id);
});

test("a nearly right old typed answer stays right, with its note, as stored", async () => {
  const session = await seed("vocabulary", [typed("x")]);
  const reply = await answerRevision({ sessionId: session.id, questionId: "x", responseText: "Il tombe de la pluié." });
  assert.equal(reply.correct, true);
  assert.equal(reply.grade.verdict, "correct");
  assert.match(reply.grade.why ?? "", /Tous les points sont accordés/);
  await finishRevision(session.id);
  const view = await viewOf(session.id);
  assert.equal(view.results.review[0].verdict, "correct");
  assert.match(view.results.review[0].comment, /Tous les points sont accordés/);
  assert.equal(view.score, 1);
  await done(session.id);
});

test("the results agree with the stored score, on every kind of answer", async () => {
  const session = await seed("mixed", [
    choice("right"),
    choice("wrong"),
    choice("reveal"),
    { ...choice("g"), kind: "grammar", topicTitle: "Le subjonctif", topicId: "subj", gradingPolicy: "grammar_strict" } as RevisionQuestion,
  ]);
  await answerRevision({ sessionId: session.id, questionId: "right", answer: 0 });
  await answerRevision({ sessionId: session.id, questionId: "wrong", answer: 2 });
  await answerRevision({ sessionId: session.id, questionId: "reveal", reveal: true });
  await answerRevision({ sessionId: session.id, questionId: "g", answer: 0 });
  assert.equal((await viewOf(session.id)).results, null, "no results before the end");
  await finishRevision(session.id);
  const view = await viewOf(session.id);
  const verdicts = view.results.review.map((item: { verdict: string }) => item.verdict);
  assert.deepEqual(verdicts, ["correct", "incorrect", "incorrect", "correct"]);
  assert.equal(verdicts.filter((verdict: string) => verdict === "correct").length, view.score);
  assert.equal(view.results.review.length, view.questionCount);
  const reveal = view.results.review[2];
  assert.equal(reveal.leftBlank, true);
  assert.equal(reveal.verdictWord, "Réponse révélée");
  assert.deepEqual(view.results.review.map((item: { section: string }) => item.section), ["Vocabulaire", "Vocabulaire", "Vocabulaire", "Grammaire"]);
  assert.equal(view.results.grades.right.verdict, "correct");
  assert.equal(view.results.grades.reveal.correctIndex, 0);
  await done(session.id);
});

test("a section stays out of the results unless the session is mixed", async () => {
  const session = await seed("vocabulary", [choice("a")]);
  await answerRevision({ sessionId: session.id, questionId: "a", answer: 0 });
  await finishRevision(session.id);
  const view = await viewOf(session.id);
  assert.equal(view.results.review[0].section, null);
  await done(session.id);
});

test("a mixed session opens on the analysis page", async () => {
  const session = await seed("mixed", [choice("a")]);
  await answerRevision({ sessionId: session.id, questionId: "a", answer: 0 });
  await finishRevision(session.id);
  const analysis = await loadAnswerAnalysis("practice", session.id);
  assert.equal(analysis.questions[0].verdict, "correct");
  await done(session.id);
});

test("a card's rating is its verdict: only À revoir is wrong, and Difficile doesn't count as well remembered", async () => {
  const session = await seed("flashcards", [card("a"), card("b"), card("c"), card("d")]);
  for (const [questionId, answer] of [["a", 0], ["b", 1], ["c", 2], ["d", 3]] as const)
    await answerRevision({ sessionId: session.id, questionId, answer });
  await finishRevision(session.id);
  const view = await viewOf(session.id);
  assert.deepEqual(view.results.review.map((item: { verdict: string }) => item.verdict), ["incorrect", "partial", "correct", "correct"]);
  assert.deepEqual(view.results.review.map((item: { verdictWord: string }) => item.verdictWord), ["À revoir", "Difficile", "Bien", "Facile"]);
  assert.equal(view.results.review[0].itemLabel, "Carte 1");
  assert.deepEqual(view.results.review[0].body, { kind: "flashcard", recall: "À revoir", back: "to go", context: "Nous allons partir.", notes: "Irrégulier." });
  assert.equal(view.score, 2);
  assert.deepEqual(Object.values(view.results.grades).map((grade) => (grade as { verdict: string }).verdict), ["incorrect", "partial", "correct", "correct"]);
  await done(session.id);
});

test("a typed question nobody can answer now stays out of the score, the count and the word's schedule", async () => {
  const word = await db.vocabularyItem.create({ data: { french: "reformuler-test", english: "x", saved: true, nextReviewDate: new Date("2026-01-01") } });
  const other = await db.vocabularyItem.create({ data: { french: "autre-test", english: "y", saved: true, nextReviewDate: new Date("2026-01-01") } });
  const session = await seed("vocabulary", [typed("x", { wordId: word.id }), choice("a", { wordId: other.id })]);
  await answerRevision({ sessionId: session.id, questionId: "x", reveal: true });
  await answerRevision({ sessionId: session.id, questionId: "a", answer: 0 });
  await finishRevision(session.id);
  const view = await viewOf(session.id);
  assert.equal(view.score, 1);
  assert.equal(view.questionCount, 1);
  assert.equal(await db.reviewLog.count({ where: { vocabularyId: word.id } }), 0);
  assert.equal(await db.reviewLog.count({ where: { vocabularyId: other.id } }), 1);
  assert.equal(view.results.review[0].verdict, "not_recorded");
  assert.equal(view.results.review[0].leftBlank, undefined);
  await db.reviewLog.deleteMany({ where: { vocabularyId: { in: [word.id, other.id] } } });
  await db.vocabularyItem.deleteMany({ where: { id: { in: [word.id, other.id] } } });
  await done(session.id);
});

test("taking missed questions again leaves out what can't be clicked", async () => {
  const session = await seed("vocabulary", [typed("x"), choice("a")]);
  await answerRevision({ sessionId: session.id, questionId: "x", reveal: true });
  await answerRevision({ sessionId: session.id, questionId: "a", answer: 2 });
  await finishRevision(session.id);
  const again = await startRevision({
    mode: "vocabulary",
    targetMode: "count",
    targetValue: 5,
    includeOtherSaved: true,
    topicIds: [],
    provider: "manual",
    retrySessionId: session.id,
  });
  const questions = "session" in again ? again.session?.questions : [];
  assert.deepEqual(questions?.map((question) => question.responseType), ["choice"]);
  const fresh = "session" in again ? again.session?.id : undefined;
  await db.practiceSession.deleteMany({ where: { id: { in: [session.id, fresh ?? ""] } } });
});

test("a saved session of an unreadable shape still opens, with what can be read", async () => {
  const session = await db.practiceSession.create({
    data: {
      kind: "vocabulary",
      reference: "revision",
      status: "completed",
      questionsJson: JSON.stringify([choice("fine"), { id: "broken", kind: "vocabulary" }]),
      metaJson: "{not json",
      questionCount: 2,
      answers: { create: [{ questionId: "fine", answer: 0, correct: true }] },
    },
  });
  const view = await viewOf(session.id);
  assert.equal(view.questions.length, 2);
  assert.equal(view.results.review[0].verdict, "correct");
  assert.equal(view.results.review[1].body.kind, "unreadable");
  assert.deepEqual(view.meta, {});
  assert.equal(toRevisionQuizQuestion(view.questions[1], 1).kind, "choice" === view.questions[1].responseType ? "choice" : "legacyTyped");
  await done(session.id);
});

test("abandoning still works and nothing here calls an AI", async () => {
  const session = await seed("vocabulary", [choice("a")]);
  await abandonRevision(session.id);
  assert.equal((await db.practiceSession.findUniqueOrThrow({ where: { id: session.id } })).status, "abandoned");
  await done(session.id);
});

// What's gone

test("the old question screen and results are gone from this screen", () => {
  const screen = fs.readFileSync("src/components/flashcards/RevisionStudio.tsx", "utf8");
  for (const gone of [
    "SessionReview",
    "AnswerFeedback",
    "InteractivePracticeAnswer",
    "submitAnswer",
    "gradeFlashcard",
    "revision-answer-option",
    "revision-flashcard",
    "revision-results",
    "revision-question-main",
    "Modifier ma réponse",
  ])
    assert.ok(!screen.includes(gone), gone);
  assert.ok(screen.includes("<RevisionQuiz"));
  const css = fs.readFileSync("src/app/flashcards/revision.css", "utf8");
  for (const gone of [".revision-flashcard", ".revision-result-metrics", ".revision-review-item"]) assert.ok(!css.includes(gone), gone);
});

test("the new mount holds no key, colour literal or raw control", () => {
  for (const file of ["RevisionQuiz.tsx", "FlashcardQuestion.tsx", "RevisionQuiz.module.css"]) {
    const text = fs.readFileSync(`src/components/flashcards/${file}`, "utf8");
    assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(|gradient/i.test(text), file);
    assert.ok(!/<button|correctIndex/.test(text), file);
  }
});
