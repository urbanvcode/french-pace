// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuizSession, type QuizAdapter, type QuizSessionConfig } from "../src/components/quiz-system/quiz-session";
import { choiceReviewItem } from "../src/lib/quiz/client-review";
import { summarize } from "../src/components/quiz-system/results";
import {
  firstUnanswered,
  newsGrade,
  newsReview,
  newsScore,
  readNewsAnswers,
  toNewsQuizQuestion,
  type NewsQuestion,
} from "../src/components/easy-news/news-quiz";
import { quizTypeLabel, toWordQuizQuestion, wordQuizGrade, type WordQuizData } from "../src/components/vocabulary/word-quiz";
import {
  conversationReview,
  naturalCount,
  openingTurn,
  readTurnAnswers,
  toTurnQuestion,
  turnGrade,
} from "../src/components/daily-french/conversation-quiz";
import { dailyFrenchSchema } from "../src/lib/daily-french";

/* Chunk 10.10: the three mounts whose key is already in the browser, and the shell's solo option. */

const questions: NewsQuestion[] = [
  {
    questionFrench: "Que prépare la ville ?",
    sourceVersion: "both",
    options: ["De nouveaux espaces", "Une compétition", "Un voyage", "Une émission"],
    correctIndex: 0,
    explanation: "La ville prépare de nouveaux espaces.",
    evidenceQuote: "« La ville prépare de nouveaux espaces. »",
  },
  {
    questionFrench: "Quand ?",
    sourceVersion: "easy",
    options: ["Au printemps", "En hiver", "Demain", "L’an dernier"],
    correctIndex: 0,
    explanation: "Au printemps.",
    evidenceQuote: "Le projet commencera au printemps.",
  },
];

test("an article's answers are read as the progress route keeps them, and nothing else", () => {
  assert.deepEqual(readNewsAnswers('{"0":1,"1":3}'), { "0": 1, "1": 3 });
  assert.deepEqual(readNewsAnswers('{"0":4,"x":1,"1":-1,"2":1.5}'), {});
  assert.deepEqual(readNewsAnswers("not json"), {});
  assert.deepEqual(readNewsAnswers("[1,2]"), {});
});

test("an article's question holds no key; the mark carries the reason and the proof", () => {
  const question = toNewsQuizQuestion(questions[0], 0);
  const text = JSON.stringify(question);
  assert.ok(!/correctIndex|explanation|evidence|Preuve/.test(text), "the question shows no key");
  assert.equal(question.id, "0");
  assert.equal(question.prompt.instruction, "À propos de : Les deux versions");
  const wrong = newsGrade(questions[0], 2);
  assert.equal(wrong.verdict, "incorrect");
  assert.equal(wrong.correctIndex, 0);
  assert.match(wrong.why ?? "", /Preuve : « La ville prépare de nouveaux espaces\. »$/u, "a quote's own marks aren't doubled");
  assert.equal(newsGrade(questions[0], 0).verdict, "correct");
});

test("an article's score is the number of right answers, as the route has stored it", () => {
  assert.equal(newsScore(questions, { "0": 0, "1": 2 }), 1);
  assert.equal(newsScore(questions, { "0": 0, "1": 0 }), 2);
  assert.equal(newsScore(questions, {}), 0);
  assert.equal(firstUnanswered(questions, { "0": 0 }), 1);
  assert.equal(firstUnanswered(questions, { "0": 0, "1": 1 }), 0);
});

test("an article's review has a line per question, the right answer marked and yours beside it", () => {
  const items = newsReview(questions, { "0": 1, "1": 0 });
  assert.deepEqual(
    items.map((item) => item.verdict),
    ["incorrect", "correct"],
  );
  const body = items[0].body;
  assert.equal(body.kind, "choice");
  if (body.kind !== "choice") return;
  assert.deepEqual(
    body.options.map((option) => [option.yours, option.correct]),
    [
      [false, true],
      [true, false],
      [false, false],
      [false, false],
    ],
  );
  const summary = summarize(items);
  assert.equal(summary.right, 1);
  assert.equal(summary.total, 2);
  // A question with no kept choice is not counted wrong.
  assert.equal(newsReview(questions, {})[0].verdict, "not_recorded");
});

test("choiceReviewItem tells an out-of-range choice from a wrong one, and a missing key from a real one", () => {
  const base = { id: "a", number: 1, prompt: "?", options: ["x", "y"], correctIndex: 1 };
  assert.equal(choiceReviewItem({ ...base, picked: 1 }).verdict, "correct");
  assert.equal(choiceReviewItem({ ...base, picked: 0 }).verdict, "incorrect");
  assert.equal(choiceReviewItem({ ...base, picked: 7 }).verdict, "not_recorded");
  const noKey = choiceReviewItem({ ...base, picked: 0, correctIndex: 9 });
  assert.ok(noKey.body.kind === "choice" && noKey.body.keyMissing && noKey.body.options.every((option) => !option.correct));
  const reasons = choiceReviewItem({ ...base, picked: 0, reasons: ["pas ça", " "] });
  assert.ok(reasons.body.kind === "choice" && reasons.body.options[0].reason === "pas ça" && reasons.body.options[1].reason === null);
});

test("a word's question shows its kind, holds no key, and is marked from the question itself", () => {
  const quiz: WordQuizData = {
    questionType: "collocation",
    question: "Quelle expression ?",
    options: ["a", "b", "c", "d"],
    correctIndex: 2,
    explanation: "Parce que.",
  };
  const question = toWordQuizQuestion(quiz);
  assert.equal(question.prompt.section, "Association naturelle");
  assert.ok(!/correctIndex|explanation|Parce/.test(JSON.stringify(question)));
  assert.deepEqual(wordQuizGrade(quiz, 2), { verdict: "correct", correctIndex: 2, why: "Parce que." });
  assert.equal(wordQuizGrade(quiz, 0).verdict, "incorrect");
  assert.equal(quizTypeLabel(undefined), "Question en contexte");
  assert.equal(quizTypeLabel("nonsense"), "Question en contexte");
});

test("solo: one question is checked and tried again, and has nothing to move on to or finish", async () => {
  const adapter: QuizAdapter<{ id: string }, number, { verdict: "correct" | "incorrect" }, null> = {
    load: async () => ({ questions: [{ id: "only" }] }),
    save: async () => {},
    grade: async ({ answer }) => ({ verdict: answer === 1 ? "correct" : "incorrect" }),
    finish: async () => ({ result: null }),
  };
  const config = { mode: "practice-immediate", adapter, solo: true, retryable: true, checkOnAnswer: () => true } as QuizSessionConfig<
    { id: string },
    number,
    { verdict: "correct" | "incorrect" },
    null
  >;
  const solo = createQuizSession(config);
  await solo.load();
  assert.equal(solo.primaryAction(), "check");
  solo.answer("only", 0);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(solo.view("only").grade?.verdict, "incorrect");
  assert.equal(solo.primaryAction(), "none", "nothing to finish");
  assert.equal(solo.mayRetry({ id: "only" }), true);
  solo.tryAgain("only");
  assert.equal(solo.view("only").grade, null);
  assert.equal(solo.primaryAction(), "check");
  // Without solo, the same quiz ends: the option changes nothing else.
  const plain = createQuizSession({ ...config, solo: false });
  await plain.load();
  plain.answer("only", 1);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(plain.primaryAction(), "finish");
});

const turnContent = dailyFrenchSchema.parse({
  titleFrench: "Le café",
  settingFrench: "Un café de quartier.",
  objectiveFrench: "Commander un café.",
  turns: Array.from({ length: 6 }, (_, index) => ({
    speaker: "Camille",
    partnerFrench: `Réplique ${index + 1}`,
    partnerEnglish: `Line ${index + 1}`,
    promptFrench: `Que répondre ${index + 1} ?`,
    promptEnglish: `What to say ${index + 1}?`,
    correctIndex: index % 3,
    options: [0, 1, 2].map((option) => ({
      french: `Réponse ${index + 1}${"abc"[option]}`,
      english: `Reply ${option}`,
      feedbackFrench: `Conseil ${index + 1}${"abc"[option]}`,
    })),
    coach: [{ type: "word", target: "Réplique", title: "Un mot", explanationFrench: "Un mot utile." }],
  })),
});

test("a conversation's turn shows its three replies with their translations and no key", () => {
  const question = toTurnQuestion(turnContent.turns[1], 1);
  assert.equal(question.id, "1");
  assert.deepEqual(question.options, ["Réponse 2a", "Réponse 2b", "Réponse 2c"]);
  assert.deepEqual(question.optionsEnglish, ["Reply 0", "Reply 1", "Reply 2"]);
  assert.equal(question.prompt.textEnglish, "What to say 2?");
  assert.ok(!/correctIndex|Conseil/.test(JSON.stringify(question)));
});

test("a reply is marked with the coach's word on the reply that was chosen", () => {
  const grade = turnGrade(turnContent.turns[1], 0);
  assert.equal(grade.verdict, "incorrect");
  assert.equal(grade.correctIndex, 1);
  assert.equal(grade.why, "Conseil 2a");
  assert.equal(turnGrade(turnContent.turns[1], 1).verdict, "correct");
});

test("a conversation's replies are read in range, counted as natural, and reviewed turn by turn", () => {
  assert.deepEqual(readTurnAnswers(turnContent, { "0": 0, "1": 3, "9": 0, x: 1 } as Record<string, number>), { "0": 0 });
  const answers = { "0": 0, "1": 0, "2": 2, "3": 1, "4": 1, "5": 2 };
  assert.equal(naturalCount(turnContent, answers), 4);
  const review = conversationReview(turnContent, answers);
  assert.equal(review.length, 6);
  assert.deepEqual(
    review.map((item) => [item.verdict, item.verdictWord]),
    [
      ["correct", "Naturelle"],
      ["incorrect", "Moins naturelle"],
      ["correct", "Naturelle"],
      ["incorrect", "Moins naturelle"],
      ["correct", "Naturelle"],
      ["correct", "Naturelle"],
    ],
  );
  assert.equal(review[1].itemLabel, "Tour 2");
  assert.equal(review[0].sourceText, "Réplique 1");
  // Every option keeps the coach's reason, not just the one chosen.
  const body = review[1].body;
  assert.ok(body.kind === "choice" && body.options.every((option) => option.reason?.startsWith("Conseil 2")));
  assert.equal(conversationReview(turnContent, {})[0].verdict, "not_recorded");
  assert.equal(openingTurn(turnContent, 3), 3);
  assert.equal(openingTurn(turnContent, 99), 5);
  assert.equal(openingTurn(turnContent, -2), 0);
});

test("the three screens mount the shell, and their old question cards and results are gone", () => {
  const news = readFileSync("src/components/easy-news/EasyNewsStudy.tsx", "utf8");
  assert.match(news, /<NewsQuiz/);
  assert.doesNotMatch(news, /easy-news-question|easy-news-answer-feedback|saveAnswers/);
  const card = readFileSync("src/components/vocabulary/WordCard.tsx", "utf8");
  assert.match(card, /<WordQuiz/);
  assert.doesNotMatch(card, /modal-quiz-opt|modal-quiz-explanation|handleSelectQuizOption|selectedOption/);
  const daily = readFileSync("src/components/daily-french/DailyFrenchConversation.tsx", "utf8");
  assert.match(daily, /<ConversationQuiz/);
  assert.doesNotMatch(daily, /chooseOption|moveTo|saveProgress|className=\{c\.suggestion\}|c\.replyArea|c\.turnNav|c\.completion/);
  // The shell mounts keep their own grading habit: a click marks at once, with no « Vérifier ».
  for (const file of ["easy-news/NewsQuiz.tsx", "vocabulary/WordQuiz.tsx", "daily-french/ConversationQuiz.tsx"])
    assert.match(readFileSync(`src/components/${file}`, "utf8"), /checkOnAnswer=\{\(\) => true\}/, file);
  // And none of the new files draws a raw control or a colour of its own.
  for (const file of [
    "easy-news/NewsQuiz.tsx",
    "easy-news/news-quiz.ts",
    "vocabulary/WordQuiz.tsx",
    "vocabulary/word-quiz.ts",
    "daily-french/ConversationQuiz.tsx",
    "daily-french/ConversationThread.tsx",
    "daily-french/conversation-quiz.ts",
    "grammar-lab/LabQuiz.tsx",
    "grammar-lab/lab-quiz.ts",
    "grammar-lab/LabQuiz.module.css",
  ]) {
    const source = readFileSync(`src/components/${file}`, "utf8");
    assert.doesNotMatch(source, /<button|#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|from "lucide-react"/iu, file);
  }
});
