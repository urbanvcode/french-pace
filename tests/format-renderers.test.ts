import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import samples from "../src/app/design/quiz/formats/format-samples.json";
import { rightTiles } from "../src/app/design/quiz/formats/right-tiles";
import {
  buildComplete,
  classifyComplete,
  classifyMark,
  formatIsAnswered,
  fromStoredBuild,
  fromStoredClassify,
  fromStoredGapText,
  fromStoredMatch,
  fromStoredOrder,
  fromStoredRepeat,
  gapMark,
  gapTextComplete,
  initialOrder,
  legacyBlankAnswers,
  matchComplete,
  matchMark,
  mixItems,
  orderComplete,
  orderMarks,
  repeatComplete,
  readableSentence,
  restoreTiles,
  toBuildQuestion,
  toClassifyQuestion,
  toGapTextQuestion,
  toLegacyTypedQuestion,
  toMatchQuestion,
  toOrderQuestion,
  toRepeatQuestion,
  toStoredBuild,
  toStoredClassify,
  toStoredGapText,
  toStoredMatch,
  toStoredOrder,
  toStoredRepeat,
  type BuildQuestionData,
  type ClassifyQuestionData,
  type GapTextQuestionData,
  type MatchQuestionData,
  type OrderQuestionData,
} from "../src/components/quiz-system/formats";
import { assessInteractiveAnswer, type InteractiveQuestion } from "../src/lib/interactive-practice";
import { assessListeningTask, publicListeningTask, type ListeningTask } from "../src/lib/listening-tasks";
import { fromActivityQuestion, type ActivityQuestion } from "../src/lib/quiz/activity-adapter";
import type { QuizItem, QuizItemOf } from "../src/lib/quiz/schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Stored = Record<string, any>;
const rows = samples as Stored[];
const stored = (key: string): Stored => {
  const found = rows.find((row) => row.key === key);
  assert.ok(found, key);
  return found;
};
const item = <K extends QuizItem["kind"]>(key: string, kind: K): QuizItemOf<K> => {
  const made = fromActivityQuestion({ ...(stored(key) as ActivityQuestion), id: key });
  assert.equal(made.kind, kind, key);
  return made as QuizItemOf<K>;
};
const ofKind = (kind: string) => rows.filter((row) => fromActivityQuestion({ ...(row as ActivityQuestion), id: row.key }).kind === kind);

test("every real sample becomes a public question with no key in it", () => {
  const leaks = /correctOrder|correctCategories|correctIndex|expectedAnswer|acceptedAnswers|explanation|evidence|rationale|"answer"/;
  for (const row of rows) {
    const made = fromActivityQuestion({ ...(row as ActivityQuestion), id: row.key });
    const publicQuestion =
      made.kind === "order"
        ? toOrderQuestion(made)
        : made.kind === "classify"
          ? toClassifyQuestion(made)
          : made.kind === "match"
            ? toMatchQuestion(made)
            : made.kind === "gapText"
              ? toGapTextQuestion(made)
              : made.kind === "build"
                ? toBuildQuestion(made)
                : made.kind === "repeat"
                  ? toRepeatQuestion(made)
                  : made.kind === "legacyTyped"
                    ? toLegacyTypedQuestion(made)
                    : null;
    assert.ok(publicQuestion, row.key);
    assert.doesNotMatch(JSON.stringify(publicQuestion), leaks, row.key);
    assert.equal(publicQuestion.kind, made.kind);
    assert.equal(publicQuestion.id, made.id);
  }
});

test("the 19 samples cover every format, and each real shape is there", () => {
  const kinds = new Set(rows.map((row) => fromActivityQuestion({ ...(row as ActivityQuestion), id: row.key }).kind));
  assert.deepEqual([...kinds].sort(), ["build", "classify", "gapText", "legacyTyped", "match", "order", "repeat"]);
  assert.equal(rows.length, 19);
  assert.ok(rows.some((row) => row.matchRightLanguage === "en"));
  assert.ok(rows.some((row) => row.textLayout === "message") && rows.some((row) => row.textLayout === "text"));
  assert.ok(rows.some((row) => row.audioText && row.responseType === "tiles"));
  assert.ok(rows.some((row) => row.blanks));
});

test("a mix is the same every time and is never the right order", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  assert.deepEqual(mixItems(items, "q1"), mixItems(items, "q1"));
  for (const seed of ["", "a", "q1", "chronologie_decisions", "zzzz", "0", "abc", "q99"])
    assert.notDeepEqual(
      mixItems(items, seed, ["a", "b", "c", "d"]).map((entry) => entry.id),
      ["a", "b", "c", "d"],
      seed,
    );
  assert.deepEqual(mixItems([{ id: "only" }], "x"), [{ id: "only" }]);
  // With two items a turn and a reversal can land back on the right order: that is the case the guard is for.
  const two = [{ id: "a" }, { id: "b" }];
  assert.deepEqual(mixItems(two, "a", ["a", "b"]).map((entry) => entry.id), ["b", "a"]);
  assert.deepEqual(mixItems(two, "ab", ["a", "b"]).map((entry) => entry.id), ["b", "a"]);
  assert.deepEqual(mixItems(two, "a").map((entry) => entry.id), ["a", "b"], "without a right order to avoid, the plain mix stands");
  assert.equal(mixItems(items, "q1").length, 4);
});

test("an order question is mixed as today's listening tasks are", () => {
  for (const row of rows.filter((entry) => entry.task?.kind === "chronology")) {
    const question = toOrderQuestion(item(row.key, "order"));
    const old = publicListeningTask(row.task as ListeningTask, row.key);
    assert.deepEqual(
      question.items.map((entry) => entry.id),
      old.items.map((entry) => entry.id),
      row.key,
    );
    assert.deepEqual(question.items, old.items);
  }
});

test("a match question holds the words in a different order from their clues", () => {
  for (const row of ofKind("match")) {
    const made = item(row.key, "match");
    const question = toMatchQuestion(made);
    assert.deepEqual(question.lefts, made.pairs.map((pair) => pair.left));
    assert.deepEqual([...question.rights].sort(), made.pairs.map((pair) => pair.right).sort());
    assert.notDeepEqual(question.rights, made.pairs.map((pair) => pair.right), row.key);
    assert.equal(question.leftLanguage, made.leftLanguage ?? "fr");
  }
  assert.equal(toMatchQuestion(item("match-fr-en", "match")).rightLanguage, "en");
});

test("stored answers: each format reads back what it wrote, in today's shapes", () => {
  const order = toOrderQuestion(item("order-4", "order"));
  const answer = initialOrder(order);
  assert.equal(toStoredOrder(answer), JSON.stringify({ order: answer }));
  assert.deepEqual(fromStoredOrder(order, toStoredOrder(answer)), answer);
  assert.equal(fromStoredOrder(order, JSON.stringify({ order: ["x", "y", "z", "w"] })), undefined);
  assert.equal(fromStoredOrder(order, JSON.stringify({ order: answer.slice(1) })), undefined);
  assert.equal(fromStoredOrder(order, JSON.stringify({ order: [answer[0], answer[0], answer[1], answer[2]] })), undefined);
  assert.equal(fromStoredOrder(order, "not json"), undefined);

  const classify = toClassifyQuestion(item("classify-2", "classify"));
  const categories = { [classify.items[0].id]: classify.categories[0].id, [classify.items[1].id]: classify.categories[1].id };
  assert.equal(toStoredClassify(categories), JSON.stringify({ categories }));
  assert.deepEqual(fromStoredClassify(classify, toStoredClassify(categories)), categories);
  assert.equal(fromStoredClassify(classify, JSON.stringify({ categories: { nope: "x" } })), undefined);
  assert.equal(fromStoredClassify(classify, JSON.stringify({ categories: { [classify.items[0].id]: "nope" } })), undefined);

  const match = toMatchQuestion(item("match-3", "match"));
  const pairs = Object.fromEntries(match.lefts.map((left, index) => [left, match.rights[index]]));
  assert.deepEqual(JSON.parse(toStoredMatch(match, pairs)), match.lefts.map((left, index) => ({ left, right: match.rights[index] })));
  assert.deepEqual(fromStoredMatch(match, toStoredMatch(match, pairs)), pairs);
  assert.deepEqual(fromStoredMatch(match, JSON.stringify([{ left: "inconnu", right: match.rights[0] }])), {});
  assert.deepEqual(fromStoredMatch(match, "{"), undefined);

  const gap = toGapTextQuestion(item("gap-conversation-named", "gapText"));
  const picks = Object.fromEntries(gap.gaps.map((entry, index) => [entry.id, index % entry.options.length]));
  const text = toStoredGapText(gap, picks);
  assert.deepEqual(
    JSON.parse(text),
    gap.gaps.map((entry) => ({ id: entry.id, answer: entry.options[picks[entry.id]] })),
  );
  assert.deepEqual(fromStoredGapText(gap, text), picks);
  assert.deepEqual(fromStoredGapText(gap, JSON.stringify([{ id: gap.gaps[0].id, answer: "mot absent" }])), {});

  assert.equal(toStoredRepeat(true), "repeated");
  assert.equal(toStoredRepeat(false), "");
  assert.equal(fromStoredRepeat("repeated"), true);
  assert.equal(fromStoredRepeat(""), false);
});

test("a stored answer from today's screens grades the same way through the app's own graders", () => {
  // Order and classify, through the listening task grader.
  for (const [key, kind] of [["order-4", "order"], ["order-longest", "order"], ["classify-2", "classify"]] as const) {
    const row = stored(key);
    const task = row.task as ListeningTask;
    const made = item(key, kind);
    const right =
      task.kind === "chronology"
        ? toStoredOrder(task.correctOrder)
        : toStoredClassify(task.correctCategories);
    assert.equal(assessListeningTask(task, right).verdict, "correct", key);
    if (made.kind === "order") {
      const question: OrderQuestionData = toOrderQuestion(made);
      assert.deepEqual(fromStoredOrder(question, right), task.kind === "chronology" ? task.correctOrder : undefined);
      const reversed = toStoredOrder([...made.correctOrder].reverse());
      assert.notEqual(assessListeningTask(task, reversed).verdict, "correct", key);
    } else {
      const question: ClassifyQuestionData = toClassifyQuestion(made);
      assert.deepEqual(fromStoredClassify(question, right), task.kind === "classification" ? task.correctCategories : undefined);
    }
  }
  // Match, gap text, build and repeat, through assessInteractiveAnswer.
  for (const key of ["match-3", "match-5", "match-fr-en"]) {
    const row = stored(key);
    const question: MatchQuestionData = toMatchQuestion(item(key, "match"));
    const right = Object.fromEntries((row.pairs as { left: string; right: string }[]).map((pair) => [pair.left, pair.right]));
    assert.equal(assessInteractiveAnswer(row as InteractiveQuestion, undefined, toStoredMatch(question, right)).verdict, "correct", key);
    const shifted = Object.fromEntries(question.lefts.map((left, index) => [left, question.lefts.map((l) => right[l])[(index + 1) % question.lefts.length]]));
    assert.equal(assessInteractiveAnswer(row as InteractiveQuestion, undefined, toStoredMatch(question, shifted)).verdict, "incorrect", key);
  }
  for (const key of ["gap-conversation-named", "gap-message", "gap-text-title"]) {
    const row = stored(key);
    const question: GapTextQuestionData = toGapTextQuestion(item(key, "gapText"));
    const right = Object.fromEntries((row.gaps as { id: string; correctIndex: number }[]).map((gap) => [gap.id, gap.correctIndex]));
    assert.equal(assessInteractiveAnswer(row as InteractiveQuestion, undefined, toStoredGapText(question, right)).verdict, "correct", key);
    const wrong = Object.fromEntries(question.gaps.map((gap) => [gap.id, (right[gap.id] + 1) % gap.options.length]));
    assert.equal(assessInteractiveAnswer(row as InteractiveQuestion, undefined, toStoredGapText(question, wrong)).verdict, "incorrect", key);
  }
  for (const row of ofKind("build")) {
    const question: BuildQuestionData = toBuildQuestion(item(row.key, "build"));
    const tiles = rightTiles(question.tokens, row.expectedAnswer);
    assert.equal(new Set(tiles).size, question.tokens.length, row.key);
    assert.equal(assessInteractiveAnswer(row as InteractiveQuestion, undefined, toStoredBuild(question, tiles)).verdict, "correct", row.key);
    const reversed = question.tokens.map((_, index) => question.tokens.length - 1 - index);
    assert.equal(assessInteractiveAnswer(row as InteractiveQuestion, undefined, toStoredBuild(question, reversed)).verdict, "incorrect", row.key);
  }
  assert.equal(assessInteractiveAnswer(stored("repeat") as InteractiveQuestion, undefined, toStoredRepeat(true)).verdict, "correct");
});

test("restoring tiles from a sentence finds the same words, and stops on a hopeless one", () => {
  assert.deepEqual(restoreTiles(["le", "chat", "dort"], "le chat dort"), [0, 1, 2]);
  assert.deepEqual(restoreTiles(["dort", "le", "chat"], "le chat dort"), [1, 2, 0]);
  // A repeated word uses each tile once.
  assert.deepEqual(restoreTiles(["très", "très", "bien"], "très très bien"), [0, 1, 2]);
  assert.deepEqual(restoreTiles(["a", "b"], "a c"), []);
  assert.deepEqual(restoreTiles([], ""), []);
  // A tile only counts when a space or the end follows it: « a » and « b » don't make « ab ».
  assert.deepEqual(restoreTiles(["a", "b"], "ab"), []);
  assert.deepEqual(restoreTiles(["qu", "qu'elle"], "qu'elle"), [1]);
  const many = Array.from({ length: 24 }, () => "a");
  assert.deepEqual(restoreTiles(many, `${many.join(" ")} b`), []);
  const question = toBuildQuestion(item("build-punctuation", "build"));
  const tiles = rightTiles(question.tokens, stored("build-punctuation").expectedAnswer);
  assert.deepEqual(fromStoredBuild(question, toStoredBuild(question, tiles)), tiles);
});

test("reading the sentence as a learner would gives the words and marks in reading order", () => {
  for (const row of ofKind("build")) {
    const question = toBuildQuestion(item(row.key, "build"));
    const text = rightTiles(question.tokens, row.expectedAnswer)
      .map((index) => question.tokens[index])
      .join(" ")
      .replace(/\s+([,.;:!?])/g, "$1");
    // French sets a space before ; : ! ?, which the tiles keep as their own words.
    const spaced = (value: string) => value.replace(/\s+([,.;:!?])/g, "$1").toLocaleLowerCase("fr");
    assert.equal(spaced(text), spaced(row.expectedAnswer), row.key);
  }
});

test("an answer counts as finished only when every part is placed", () => {
  const order = toOrderQuestion(item("order-4", "order"));
  assert.equal(orderComplete(order, undefined), false);
  assert.equal(orderComplete(order, initialOrder(order).slice(1)), false);
  assert.equal(orderComplete(order, [...initialOrder(order).slice(1), initialOrder(order)[1]]), false);
  assert.equal(orderComplete(order, initialOrder(order)), true);

  const classify = toClassifyQuestion(item("classify-2", "classify"));
  assert.equal(classifyComplete(classify, undefined), false);
  assert.equal(classifyComplete(classify, { [classify.items[0].id]: classify.categories[0].id }), false);
  assert.equal(classifyComplete(classify, { [classify.items[0].id]: classify.categories[0].id, [classify.items[1].id]: classify.categories[0].id }), true);

  const match = toMatchQuestion(item("match-3", "match"));
  assert.equal(matchComplete(match, undefined), false);
  assert.equal(matchComplete(match, { [match.lefts[0]]: match.rights[0] }), false);
  assert.equal(matchComplete(match, Object.fromEntries(match.lefts.map((left, index) => [left, match.rights[index]]))), true);

  const gap = toGapTextQuestion(item("gap-message", "gapText"));
  assert.equal(gapTextComplete(gap, undefined), false);
  assert.equal(gapTextComplete(gap, { [gap.gaps[0].id]: 0 }), false);
  assert.equal(gapTextComplete(gap, Object.fromEntries(gap.gaps.map((entry) => [entry.id, 0]))), true);
  // Option 0 is a real answer: a falsy index doesn't count as empty.
  assert.equal(gapTextComplete(gap, Object.fromEntries(gap.gaps.map((entry) => [entry.id, 0]))), true);

  const build = toBuildQuestion(item("build-plain", "build"));
  assert.equal(buildComplete(build, undefined), false);
  assert.equal(buildComplete(build, [0]), false);
  assert.equal(buildComplete(build, build.tokens.map((_, index) => index)), true);

  const repeat = toRepeatQuestion(item("repeat", "repeat"));
  assert.equal(repeatComplete(repeat, undefined), false);
  assert.equal(repeatComplete(repeat, false), false);
  assert.equal(repeatComplete(repeat, true), true);

  assert.equal(formatIsAnswered(order, initialOrder(order)), true);
  assert.equal(formatIsAnswered(build, []), false);
  assert.equal(formatIsAnswered(toLegacyTypedQuestion(item("legacy-repair", "legacyTyped")), "Il faut que tu fasses attention."), false);
});

test("marks say right or wrong only when the grade brings the key", () => {
  assert.deepEqual(orderMarks(["a", "b", "c"], ["a", "c", "b"]), ["right", "wrong", "wrong"]);
  assert.deepEqual(orderMarks(["a", "b"], undefined), ["none", "none"]);
  assert.deepEqual(orderMarks(undefined, ["a"]), []);

  assert.equal(classifyMark("x", { x: "1" }, { x: "1" }), "right");
  assert.equal(classifyMark("x", { x: "2" }, { x: "1" }), "wrong");
  assert.equal(classifyMark("x", { x: "2" }, undefined), "none");
  assert.equal(classifyMark("x", {}, { x: "1" }), "none");

  const pairs = [{ left: "a", right: "1" }, { left: "b", right: "2" }];
  assert.equal(matchMark("a", { a: "1" }, pairs), "right");
  assert.equal(matchMark("a", { a: "2" }, pairs), "wrong");
  assert.equal(matchMark("a", { a: "1" }, undefined), "none");
  assert.equal(matchMark("b", {}, pairs), "none");

  assert.equal(gapMark("g1", { g1: 0 }, { g1: 0 }), "right");
  assert.equal(gapMark("g1", { g1: 1 }, { g1: 0 }), "wrong");
  assert.equal(gapMark("g1", { g1: 0 }, undefined), "none");
  assert.equal(gapMark("g1", {}, { g1: 0 }), "none");
});

test("an old typed question keeps its answer for reading, and gives nothing away", () => {
  const blanks = toLegacyTypedQuestion(item("legacy-gaps", "legacyTyped"));
  assert.deepEqual(blanks.blankIds, ["b1", "b2"]);
  assert.match(blanks.sentenceTemplate ?? "", /\{\{b1\}\}/);
  assert.doesNotMatch(JSON.stringify(blanks), /finissions|réussissiez/);
  assert.deepEqual(legacyBlankAnswers(JSON.stringify([{ id: "b1", answer: "finissons" }, { id: "b2", answer: "réussissez" }])), { b1: "finissons", b2: "réussissez" });
  assert.deepEqual(legacyBlankAnswers("pas du json"), {});
  assert.deepEqual(legacyBlankAnswers(JSON.stringify([{ id: 1 }, null, { id: "b3", answer: "ok" }])), { b3: "ok" });
  const plain = toLegacyTypedQuestion(item("legacy-repair", "legacyTyped"));
  assert.equal(plain.sentenceTemplate, undefined);
  assert.equal(plain.blankIds, undefined);
});

const source = (file: string) => fs.readFileSync(`src/components/quiz-system/${file}`, "utf8");
const renderers = ["OrderQuestion.tsx", "ClassifyQuestion.tsx", "MatchQuestion.tsx", "GapTextQuestion.tsx", "BuildQuestion.tsx", "RepeatQuestion.tsx", "FormatReview.tsx", "FormatStem.tsx", "FormatQuestionView.tsx", "quiz-sound.tsx"];

test("the learner never types: no field, no text handler, no typed answer in any renderer", () => {
  for (const file of renderers) {
    const code = source(file);
    assert.doesNotMatch(code, /<input|<textarea|<select|contentEditable|role="textbox"|onChange=|AccentKeyboard|type="text"/, file);
  }
});

test("the renderers stay inside the system and hold no answer key", () => {
  for (const file of renderers) {
    const code = source(file);
    assert.doesNotMatch(code, /<button/, `${file}: use a shared control`);
    assert.doesNotMatch(code, /from "lucide-react"/, `${file}: icons come from icons.ts`);
    assert.doesNotMatch(code, /assessInteractiveAnswer|assessListeningTask|gradeInteractiveAnswer|question\.(correct|expected|answer\b)/, `${file}: the key arrives in the grade`);
    assert.doesNotMatch(code, /#[\da-f]{3,8}\b|rgba?\(|hsla?\(/i, `${file}: no colour literal`);
    assert.doesNotMatch(code, /\bstyle=\{\{/, `${file}: no inline style`);
  }
  const css = source("FormatQuestion.module.css");
  assert.doesNotMatch(css, /#[\da-f]{3,8}\b|rgba?\(|hsla?\(|gradient|border-left|--green/i);
  assert.doesNotMatch(css, /font-size:\s*\d|border-radius:\s*[1-9]/);
  // Green only for right answers: the correct tokens appear only under a right state.
  for (const block of css.split("}"))
    if (/state-correct/.test(block)) assert.match(block, /data-state="right"|\[data-state="right"\]/, block.trim().slice(0, 60));
  const types = source("formats.ts");
  for (const name of ["OrderQuestionData", "ClassifyQuestionData", "MatchQuestionData", "GapTextQuestionData", "BuildQuestionData", "RepeatQuestionData", "LegacyTypedQuestionData"]) {
    const start = types.indexOf(`export type ${name}`);
    assert.ok(start >= 0, name);
    const end = types.indexOf("\n};", start);
    assert.doesNotMatch(types.slice(start, end), /correct|expected|answer:/i, `${name} holds no key`);
  }
});

test("a review view exists for every format and the shell is untouched", () => {
  const review = source("FormatReview.tsx");
  const view = source("FormatQuestionView.tsx");
  for (const kind of ["order", "classify", "match", "gapText", "build", "repeat", "legacyTyped"]) {
    assert.match(review, new RegExp(`case "${kind}"`), `review ${kind}`);
    assert.match(view, new RegExp(`case "${kind}"`), `view ${kind}`);
  }
  assert.match(review, /export function (Order|Classify|Match|GapText|Build|Repeat|LegacyTyped)Review/);
  const index = source("index.ts");
  for (const name of ["OrderReview", "ClassifyReview", "MatchReview", "GapTextReview", "BuildReview", "RepeatReview", "LegacyTypedReview", "FormatReview", "FormatQuestionView"])
    assert.match(index, new RegExp(`\\b${name}\\b`), `index exports ${name}`);
});

test("today's answer component keeps using the one tile restorer", () => {
  const old = fs.readFileSync("src/components/InteractivePracticeAnswer.tsx", "utf8");
  assert.doesNotMatch(old, /function restoreTiles/);
  assert.match(old, /restoreTiles.*from "@\/components\/quiz-system\/formats"/);
});

test("a built sentence is read plainly: marks sit against the word before, the order is kept", () => {
  assert.equal(readableSentence("Le loyer se paie chaque mois ."), "Le loyer se paie chaque mois.");
  assert.equal(readableSentence("Bien qu'elle soit fatiguée , elle étudie ."), "Bien qu'elle soit fatiguée, elle étudie.");
  assert.equal(readableSentence("paie Le loyer"), "paie Le loyer");
  const code = fs.readFileSync("src/components/quiz-system/BuildQuestion.tsx", "utf8") + fs.readFileSync("src/components/quiz-system/FormatReview.tsx", "utf8").split("export function LegacyTypedReview")[0];
  assert.doesNotMatch(code, /<PracticeAnswerDiff/, "no crossed-out diff for a built sentence");
});
