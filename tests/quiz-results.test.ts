// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  analysisHref,
  asLeftBlank,
  headline,
  lookOf,
  needsReview,
  scoreCaption,
  sectionBreakdown,
  startingFilter,
  summarize,
  summaryBadges,
  toReviewItem,
  unscoredNote,
  visibleItems,
  type ReviewItem,
} from "../src/components/quiz-system/results";
import { createQuizSession } from "../src/components/quiz-system/quiz-session";
import { analyseItem, type AnalysisVerdict, type RawAnswer } from "../src/lib/quiz/answer-analysis";
import type { QuizItem } from "../src/lib/quiz/schema";

const item = (id: string, verdict: AnalysisVerdict, section: string | null = null): ReviewItem => ({
  id,
  number: 1,
  prompt: "Question ?",
  instruction: null,
  sourceText: null,
  errorRange: null,
  section,
  verdict,
  body: { kind: "repeat", text: "Bonjour." },
  explanation: null,
  comment: null,
});
const many = (...verdicts: AnalysisVerdict[]) => verdicts.map((verdict, index) => item(`q${index}`, verdict));

const choice: QuizItem = {
  v: 1,
  id: "c",
  kind: "choice",
  prompt: { text: "Quelle réponse ?" },
  options: ["Un", "Deux", "Trois"],
  correctIndex: 1,
  rationale: { whyCorrect: "Parce que.", perOption: [], evidence: [] },
  targets: {},
};
const analysed = (raw: RawAnswer, graded: "correct" | "partial" | "incorrect" | null) =>
  toReviewItem(analyseItem({ item: choice, number: 1, raw, graded }));

test("the score counts right answers out of those with a verdict", () => {
  const summary = summarize(many("correct", "correct", "partial", "incorrect", "not_recorded", "ungraded"));
  assert.equal(summary.right, 2);
  assert.equal(summary.partial, 1);
  assert.equal(summary.wrong, 1);
  assert.equal(summary.scored, 4);
  assert.equal(summary.total, 6);
  assert.equal(summary.toReview, 4);
  assert.equal(summary.notRecorded, 1);
  assert.equal(summary.ungraded, 1);
});

test("a question left empty counts as wrong, and one not kept doesn't count", () => {
  const notKept = analysed({}, "incorrect");
  assert.equal(notKept.verdict, "not_recorded");
  assert.equal(summarize([notKept]).scored, 0);
  const blank = asLeftBlank(notKept);
  assert.equal(blank.verdict, "incorrect");
  assert.equal(lookOf(blank), "blank");
  const summary = summarize([blank]);
  assert.equal(summary.scored, 1);
  assert.equal(summary.blank, 1);
  assert.equal(summary.wrong, 0);
});

test("only an answer that wasn't kept can be marked as left empty", () => {
  const given = analysed({ index: 0 }, "incorrect");
  assert.equal(asLeftBlank(given), given);
  assert.equal(lookOf(given), "incorrect");
  const right = analysed({ index: 1 }, "correct");
  assert.equal(asLeftBlank(right).verdict, "correct");
});

test("a verdict never survives a lost choice", () => {
  const review = analysed({}, "correct");
  assert.equal(review.verdict, "not_recorded");
  assert.equal(review.body.kind === "choice" && review.body.options.some((option) => option.yours), false);
  assert.equal(review.body.kind === "choice" && review.body.options.find((option) => option.correct)?.text, "Deux");
});

test("the review item carries only what the screen draws", () => {
  const review = toReviewItem(analyseItem({ item: choice, number: 3, raw: { index: 0 }, graded: "incorrect" }));
  assert.deepEqual(Object.keys(review).sort(), [
    "body",
    "comment",
    "errorRange",
    "explanation",
    "id",
    "instruction",
    "number",
    "prompt",
    "section",
    "sourceText",
    "verdict",
  ]);
  assert.equal(review.number, 3);
});

test("the headline tells each state apart", () => {
  assert.equal(headline(summarize(many("correct", "correct"))), "Toutes vos réponses sont justes.");
  assert.match(headline(summarize(many("incorrect", "partial"))), /^Aucune réponse juste/u);
  assert.equal(headline(summarize(many("correct", "incorrect"))), "1 question à revoir.");
  assert.equal(headline(summarize(many("correct", "incorrect", "partial"))), "2 questions à revoir.");
  assert.match(headline(summarize(many("not_recorded", "ungraded"))), /^Vos choix n’ont pas été enregistrés/u);
  assert.notEqual(headline(summarize(many("correct", "not_recorded"))), "Toutes vos réponses sont justes.");
  assert.notEqual(headline(summarize(many("correct", "ungraded"))), "Toutes vos réponses sont justes.");
});

test("the note says what stays out of the score, and agrees in number", () => {
  assert.equal(unscoredNote(summarize(many("correct"))), null);
  assert.equal(unscoredNote(summarize(many("not_recorded"))), null);
  assert.equal(unscoredNote(summarize(many("correct", "not_recorded"))), "1 question sans choix enregistré ne compte pas dans ce score.");
  assert.equal(
    unscoredNote(summarize(many("correct", "not_recorded", "not_recorded"))),
    "2 questions sans choix enregistré ne comptent pas dans ce score.",
  );
  assert.equal(
    unscoredNote(summarize(many("correct", "not_recorded", "ungraded"))),
    "1 question sans choix enregistré et 1 question sans verdict ne comptent pas dans ce score.",
  );
});

test("the caption agrees in number", () => {
  assert.equal(scoreCaption(summarize(many("incorrect"))), "réponse juste");
  assert.equal(scoreCaption(summarize(many("correct"))), "réponse juste");
  assert.equal(scoreCaption(summarize(many("correct", "correct"))), "réponses justes");
});

test("badges leave the right answers to the score, and skip what is empty", () => {
  assert.deepEqual(summaryBadges(summarize(many("correct"))), []);
  const looks = summaryBadges(
    summarize([...many("correct", "partial", "incorrect", "not_recorded", "ungraded"), asLeftBlank(item("b", "not_recorded"))]),
  ).map((badge) => badge.look);
  assert.deepEqual(looks, ["partial", "incorrect", "blank", "not_recorded", "ungraded"]);
  const words = summaryBadges(summarize(many("partial", "partial", "incorrect", "incorrect")));
  assert.deepEqual(
    words.map((badge) => `${badge.count} ${badge.word}`),
    ["2 en partie justes", "2 fausses"],
  );
  assert.equal(summaryBadges(summarize(many("incorrect")))[0].word, "fausse");
});

test("À revoir holds everything that isn't right, with nothing guessed away", () => {
  const items = many("correct", "partial", "incorrect", "not_recorded", "ungraded");
  assert.deepEqual(
    items.filter(needsReview).map((entry) => entry.verdict),
    ["partial", "incorrect", "not_recorded", "ungraded"],
  );
  assert.equal(visibleItems(items, "all").length, 5);
  assert.equal(visibleItems(items, "review").length, 4);
});

test("the filter opens on what is left to do, or on everything when nothing is", () => {
  assert.equal(startingFilter(many("correct", "incorrect"), null), "review");
  assert.equal(startingFilter(many("correct", "correct"), null), "all");
  assert.equal(startingFilter(many("correct", "not_recorded"), null), "review");
  assert.equal(startingFilter(many("correct", "incorrect"), "all"), "all");
  assert.equal(startingFilter(many("correct", "correct"), "review"), "review");
  assert.equal(startingFilter(many("correct", "incorrect"), "autre"), "review");
});

test("parts are counted in the order they appear, and one part makes no breakdown", () => {
  assert.deepEqual(sectionBreakdown(many("correct", "incorrect")), []);
  assert.deepEqual(sectionBreakdown([item("a", "correct", "Écoute"), item("b", "incorrect", "Écoute")]), []);
  const parts = sectionBreakdown([
    item("a", "correct", "Écoute"),
    item("b", "correct", "Lecture"),
    item("c", "incorrect", "Écoute"),
    item("d", "not_recorded", "Lecture"),
    item("e", "partial", " "),
  ]);
  assert.deepEqual(
    parts.map(({ name, summary }) => [name, summary.right, summary.scored]),
    [
      ["Écoute", 1, 2],
      ["Lecture", 1, 1],
      ["Autres questions", 0, 1],
    ],
  );
});

test("the page link names the attempt safely", () => {
  assert.equal(analysisHref({ source: "activity", id: "a b&c" }), "/analyser?source=activity&id=a%20b%26c");
});

test("review can open at a named question, and only after the end", async () => {
  const session = createQuizSession<{ id: string }, number, { verdict: "correct" }, string>({
    mode: "practice-batch",
    adapter: {
      load: async () => ({ questions: [{ id: "a" }, { id: "b" }, { id: "c" }], saved: { answers: { a: 0, b: 0, c: 0 } } }),
      save: async () => {},
      finish: async () => ({ result: "fini" }),
    },
  });
  await session.load();
  session.startReview("b");
  assert.equal(session.getState().phase, "active");
  await session.finish();
  session.startReview("b");
  assert.equal(session.getState().phase, "reviewing");
  assert.equal(session.getState().index, 1);
  session.closeReview();
  session.startReview();
  assert.equal(session.getState().index, 0);
  session.closeReview();
  session.startReview("inconnue");
  assert.equal(session.getState().index, 0);
  session.closeReview();
  // A button can hand it its click: that is not a question.
  (session.startReview as unknown as (value: unknown) => void)({ type: "click" });
  assert.equal(session.getState().index, 0);
});

const read = (file: string) => fs.readFileSync(file, "utf8");
const results = "src/components/quiz-system/QuizResults";
const views = "src/components/quiz-system/ReviewViews.tsx";

test("the results take everything from what they are given: no grader and no key lookup", () => {
  for (const file of [`${results}.tsx`, views, "src/components/quiz-system/results.ts"]) {
    const code = read(file);
    assert.doesNotMatch(code, /assessInteractiveAnswer|gradeInteractiveAnswer|assessListeningTask|gradeExam|gradeLabCheck/u, file);
    // The views hand 10.3's review views a grade made from the finished attempt's analysis; they look nothing up.
    if (file !== views) assert.doesNotMatch(code, /correctIndex|correctOrder|correctCategories|acceptedAnswers/u, file);
    assert.doesNotMatch(code, /correctIndex|acceptedAnswers/u, file);
    // The analysis is a type here: its builder, which takes the keys, stays out of the browser's way.
    assert.doesNotMatch(code, /import \{[^}]*analyseItem/u, file);
    assert.doesNotMatch(code, /^import (?!type)[^;]*lib\/quiz\/answer-analysis/mu, file);
  }
});

test("the generic results text is gone from the new screen", () => {
  const code = read(`${results}.tsx`);
  assert.doesNotMatch(code, /Ce que vous avez appris|feedback\.summary/u);
  assert.doesNotMatch(code, /percent|%/u);
});

test("the activities screen's results are the shared ones", () => {
  assert.match(read("src/components/flashcards/ActivityQuiz.tsx"), /<QuizResults\b/u);
  assert.ok(!fs.existsSync("src/components/flashcards/QuizResults.tsx"));
});

test("right, partial and wrong have distinct icons", () => {
  const icons = read("src/components/ui/icons.ts");
  const sourceOf = (name: string) => new RegExp(`(\\w+) as ${name}\\b|const ${name} = (\\w+)`, "u").exec(icons)?.slice(1).find(Boolean);
  const names = ["CorrectIcon", "PartialIcon", "WrongIcon", "NotRecordedIcon"].map(sourceOf);
  assert.ok(names.every(Boolean), String(names));
  assert.equal(new Set(names).size, 4);
});

test("the results stylesheet is tokens only, with no green apart from right answers", () => {
  const css = read(`${results}.module.css`);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|gradient/iu);
  for (const rule of css.matchAll(/([^{}]+)\{([^{}]*--state-correct[^{}]*)\}/gu)) {
    const selector = rule[1].trim();
    assert.match(selector, /right|scoreMark|empty/u, selector);
  }
  // An explanation sits on nothing coloured, and no card gets a coloured side.
  assert.doesNotMatch(css, /border-left/u);
  const why = /\.why \{([^}]*)\}/u.exec(css)?.[1] ?? "";
  assert.doesNotMatch(why, /background|border/u);
});

test("the results use the shared control and icon names, and no raw button", () => {
  for (const file of [`${results}.tsx`, views]) {
    const code = read(file);
    assert.doesNotMatch(code, /<button/u, file);
    assert.doesNotMatch(code, /from "lucide-react"/u, file);
  }
});

test("each format's view is there, typed by the same data as the 11.1 page", () => {
  const code = read(views);
  // One review per format: 10.3's views draw them, and these only translate.
  for (const name of ["OrderReview", "ClassifyReview", "MatchReview", "GapTextReview", "BuildReview", "RepeatReview", "LegacyTypedReview"])
    assert.match(code, new RegExp(`<${name}\\b`, "u"), name);
  for (const kind of ["choice", "gaps", "pairs", "classify", "sentence", "order", "repeat", "unreadable"])
    assert.match(code, new RegExp(`^  ${kind}: \\w+,$`, "mu"), kind);
  assert.match(code, /type ReviewViews = \{ \[K in ReviewBodyKind\]/u);
});

test("the analyser link can open at one question, and escapes it", () => {
  assert.equal(analysisHref({ source: "activity", id: "a b" }), "/analyser?source=activity&id=a%20b");
  assert.equal(analysisHref({ source: "activity", id: "a" }, "q&1"), "/analyser?source=activity&id=a&question=q%261");
});
