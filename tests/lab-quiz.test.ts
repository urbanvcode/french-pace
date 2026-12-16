// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LAB_DEMOS } from "../src/lib/grammar-lab/fixtures";
import { gradeLabCheck, publicLabCheck, type LabCheck } from "../src/lib/grammar-lab/schema";
import {
  firstOpenCheck,
  isClickCheck,
  labAnswerOf,
  labGradeOf,
  labIsAnswered,
  labKeyAnswer,
  labReply,
  labReviewItem,
  labRevealed,
  pairsOfKey,
  toLabQuizQuestion,
} from "../src/components/grammar-lab/lab-quiz";
import type { LabFeedback } from "../src/components/grammar-lab/LabCheck";

const everyCheck = LAB_DEMOS.flatMap((demo) => demo.lesson.steps.flatMap((step) => step.checks));
// No stored demo uses repair: it is the transform check under its other name, which the schema allows.
const one = (kind: LabCheck["kind"]): LabCheck =>
  kind === "repair"
    ? { ...structuredClone(everyCheck.find((check) => check.kind === "transform")!), kind: "repair" }
    : structuredClone(everyCheck.find((check) => check.kind === kind)!);
const feedbackFor = (check: LabCheck, input: Parameters<typeof gradeLabCheck>[1] & { order?: number[] }, extra: Partial<LabFeedback> = {}): LabFeedback => ({
  ...gradeLabCheck(check, input),
  firstCorrect: false,
  revealed: false,
  attempts: 1,
  ...input,
  ...extra,
});

test("each lab format becomes the shell's click question, and an old typed one a read-only question", () => {
  assert.equal(toLabQuizQuestion(publicLabCheck(one("choice"))).kind, "choice");
  assert.equal(toLabQuizQuestion(publicLabCheck(one("order"))).kind, "build");
  assert.equal(toLabQuizQuestion(publicLabCheck(one("matching"))).kind, "match");
  for (const kind of ["gap", "transform", "repair"] as const) {
    const check = one(kind);
    assert.equal(toLabQuizQuestion(publicLabCheck(check)).kind, "legacyTyped");
    assert.equal(isClickCheck(check), false);
  }
  for (const kind of ["choice", "order", "matching"] as const) assert.equal(isClickCheck({ kind }), true);
});

test("a question never carries its key: it comes with the feedback", () => {
  for (const kind of ["choice", "order", "matching", "gap"] as const) {
    const question = JSON.stringify(toLabQuizQuestion(publicLabCheck(one(kind))));
    for (const secret of ["correctIndex", "expectedAnswer", "acceptedAnswers", "feedbackRules", "explanation"])
      assert.ok(!question.includes(secret), `${kind} shows ${secret}`);
  }
});

test("a choice, built sentence and match are read back from what the server stored", () => {
  const choice = one("choice");
  const choiceQuestion = toLabQuizQuestion(publicLabCheck(choice));
  const wrong = choice.options.findIndex((_, index) => index !== choice.correctIndex);
  const choiceFeedback = feedbackFor(choice, { choice: wrong });
  assert.equal(labAnswerOf(choiceQuestion, choiceFeedback), wrong);
  const grade = labGradeOf(choiceQuestion, choiceFeedback);
  assert.equal(grade.verdict, "incorrect");
  assert.equal((grade as { correctIndex: number }).correctIndex, choice.correctIndex);

  const order = one("order");
  const publicOrder = publicLabCheck(order);
  const orderQuestion = toLabQuizQuestion(publicOrder);
  const orderIndexes = order.expectedAnswer.split(" ").map((word) => publicOrder.tokens.indexOf(word));
  if (orderIndexes.every((index) => index >= 0)) {
    const feedback = feedbackFor(order, { answer: order.expectedAnswer, order: orderIndexes });
    assert.deepEqual(labAnswerOf(orderQuestion, feedback), orderIndexes);
    // An answer stored with no positions is found again from its words.
    assert.equal((labAnswerOf(orderQuestion, { ...feedback, order: undefined }) as number[]).length, publicOrder.tokens.length);
  }

  const match = one("matching");
  const matchQuestion = toLabQuizQuestion(publicLabCheck(match));
  const pairs = match.pairs.map(({ left, right }) => ({ left, right }));
  const matchFeedback = feedbackFor(match, { pairs });
  assert.deepEqual(labAnswerOf(matchQuestion, matchFeedback), Object.fromEntries(pairs.map((pair) => [pair.left, pair.right])));
  assert.deepEqual(
    (labGradeOf(matchQuestion, matchFeedback) as { pairs: unknown }).pairs,
    pairs,
  );
});

test("a consulted answer is shown as no pick and counts as wrong, and is never first correct", () => {
  const choice = one("choice");
  const question = toLabQuizQuestion(publicLabCheck(choice));
  const consulted: LabFeedback = {
    correct: false,
    firstCorrect: false,
    revealed: true,
    attempts: 0,
    explanation: choice.explanation,
    expectedAnswer: choice.options[choice.correctIndex!].text,
    acceptedAnswers: [],
  };
  assert.deepEqual(labAnswerOf(question, consulted), labRevealed);
  assert.equal(labGradeOf(question, consulted).verdict, "incorrect");
  const item = labReviewItem(question, 1, labRevealed, consulted);
  assert.equal(item.verdict, "incorrect");
  assert.equal(item.verdictWord, "Réponse consultée");
});

test("a right answer after another try is told apart, since the lab counts the first try", () => {
  const choice = one("choice");
  const question = toLabQuizQuestion(publicLabCheck(choice));
  const retried = feedbackFor(choice, { choice: choice.correctIndex }, { firstCorrect: false, attempts: 2 });
  assert.equal(labGradeOf(question, retried).verdict, "correct");
  const item = labReviewItem(question, 2, choice.correctIndex, retried);
  assert.equal(item.verdict, "partial");
  assert.equal(item.verdictWord, "Juste après un nouvel essai");
  const first = labReviewItem(question, 2, choice.correctIndex, { ...retried, firstCorrect: true, attempts: 1 });
  assert.equal(first.verdict, "correct");
});

test("what to post: a choice, tiles with their positions, pairs; a consulted or old typed question posts a reveal", () => {
  const choice = toLabQuizQuestion(publicLabCheck(one("choice")));
  assert.deepEqual(labReply(choice, 2), { reveal: false, input: { choice: 2 } });
  assert.deepEqual(labReply(choice, labRevealed), { reveal: true });
  const order = toLabQuizQuestion(publicLabCheck(one("order")));
  if (order.kind !== "build") throw new Error("order is a build");
  const posted = labReply(order, order.tokens.map((_, index) => index));
  assert.ok(!posted.reveal && posted.input.answer === order.tokens.join(" ") && posted.input.order?.length === order.tokens.length);
  const typed = toLabQuizQuestion(publicLabCheck(one("gap")));
  assert.deepEqual(labReply(typed, undefined as never), { reveal: true });
});

test("answered, keys and the first open check", () => {
  const choice = toLabQuizQuestion(publicLabCheck(one("choice")));
  const typed = toLabQuizQuestion(publicLabCheck(one("gap")));
  assert.equal(labIsAnswered(choice, undefined), false);
  assert.equal(labIsAnswered(choice, 0), true);
  assert.equal(labIsAnswered(choice, labRevealed), true);
  // An old typed question has nothing to answer: it may always be read.
  assert.equal(labIsAnswered(typed, undefined), true);
  assert.equal(labKeyAnswer(choice, 1), 0);
  assert.equal(labKeyAnswer(choice, 9), undefined);
  assert.equal(labKeyAnswer(typed, 1), undefined);
  assert.equal(firstOpenCheck([{ id: "a" }, { id: "b" }, { id: "c" }], { a: 1, b: 1 }), 2);
  assert.equal(firstOpenCheck([{ id: "a" }, { id: "b" }], { a: 1, b: 1 }), 0);
});

test("a match's key is read from the server's line, whatever the words", () => {
  assert.deepEqual(pairsOfKey("il → he ; elle → she"), [
    { left: "il", right: "he" },
    { left: "elle", right: "she" },
  ]);
  assert.deepEqual(pairsOfKey("pas de flèche"), []);
});

test("the series mounts the shell with the lab's own marking, and holds no typed control or old results", () => {
  const quiz = readFileSync("src/components/grammar-lab/LabQuiz.tsx", "utf8");
  const practice = readFileSync("src/components/grammar-lab/LabPractice.tsx", "utf8");
  assert.match(quiz, /<QuizShell/);
  assert.match(quiz, /\/api\/grammar-lab\/\$\{lessonId\}\/practice/);
  assert.doesNotMatch(quiz, /<input|<textarea|AccentKeyboard/);
  assert.match(practice, /<LabQuiz/);
  assert.doesNotMatch(practice, /LabCheckCard|<button|from "lucide-react"/);
  // The inline lesson checks keep their own card; the series no longer uses it.
  assert.doesNotMatch(quiz, /LabCheckCard/);
});
