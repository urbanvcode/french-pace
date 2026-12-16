// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  activityIsAnswered,
  activityKeyAnswer,
  activityQuestionId,
  answerFromStored,
  answersFromStored,
  answerToStored,
  readActivityDraft,
  readActivityView,
  responsesFor,
  toActivityQuizQuestion,
  type ActivityQuizQuestion,
  type PublicActivityQuestion,
} from "../src/components/flashcards/activity-quiz";
import { fromActivityQuestion, type ActivityQuestion } from "../src/lib/quiz/activity-adapter";
import { analyseItem } from "../src/lib/quiz/answer-analysis";
import { activityResultsFrom, gradeOfItem, stableMatchRights } from "../src/lib/schedule/activity-results";
import {
  clickPracticeFormats,
  interactivePrompt,
  matchesRequestedFormat,
  practiceFormats,
  typedPracticeFormats,
  type InteractiveQuestion,
} from "../src/lib/interactive-practice";
import { grammarExercisePrompt } from "../src/lib/generated-content";
import { studioQuizAuthoringFormats } from "../src/lib/grammar-lab/studio-quiz-formats";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";
import { readExercise } from "../src/lib/schedule/read-exercise";
import vocabularyFive from "./fixtures/vocabulary-five-formats.json";
import real from "./fixtures/real-activity-exercises.json";

const choice: PublicActivityQuestion = { id: "c", question: "Quand ?", responseType: "choice", options: ["Le matin.", "Le soir."] };
const order: PublicActivityQuestion = {
  id: "o",
  question: "Dans l’ordre.",
  responseType: "text",
  options: [],
  task: { kind: "chronology", items: [{ id: "b", text: "Ensuite" }, { id: "a", text: "D’abord" }] },
};
const classify: PublicActivityQuestion = {
  id: "k",
  question: "Classez.",
  responseType: "text",
  options: [],
  task: { kind: "classification", items: [{ id: "i", text: "Un fait" }], categories: [{ id: "dit", label: "Dit" }] },
};
const match: PublicActivityQuestion = {
  id: "m",
  question: "Associez.",
  responseType: "matching",
  options: [],
  matchLeft: ["un bail"],
  matchRight: ["a lease"],
  matchLeftLanguage: "fr",
  matchRightLanguage: "en",
};
const gaps: PublicActivityQuestion = {
  id: "g",
  question: "Complétez.",
  responseType: "conversation",
  options: [],
  turns: [{ speaker: "A", french: "Il {{g1}} là.", english: "He is there." }],
  gaps: [{ id: "g1", options: ["est", "a"] }],
  speakerNames: { A: "Léo", B: "Nora" },
  textLayout: "message",
};
const tiles: PublicActivityQuestion = { id: "t", question: "Construisez.", responseType: "tiles", options: [], tokens: ["Je", "pars", "."] };
const repeat: PublicActivityQuestion = { id: "r", question: "Répétez.", responseType: "repeat", options: [], audioText: "Bonjour." };
const typed: PublicActivityQuestion = { id: "x", question: "Écrivez.", responseType: "text", options: [] };
const blanks: PublicActivityQuestion = {
  id: "y",
  question: "Écoutez.",
  responseType: "listening_gaps",
  options: [],
  sentenceTemplate: "Il {{b1}} là.",
  blanks: [{ id: "b1" }],
};
const shape = (question: PublicActivityQuestion) => toActivityQuizQuestion(question, 0);

test("each stored question becomes the shell's format, and a typed one has no click form", () => {
  const kinds = [choice, order, classify, match, gaps, tiles, repeat, typed, blanks].map((question) => shape(question).kind);
  assert.deepEqual(kinds, ["choice", "order", "classify", "match", "gapText", "build", "repeat", "legacyTyped", "legacyTyped"]);
  const noResponseType = shape({ id: "n", question: "Ancienne.", options: ["Oui", "Non"] });
  assert.equal(noResponseType.kind, "choice");
  assert.equal(shape({ id: "n", question: "Ancienne.", options: [] }).kind, "legacyTyped");
  assert.equal(shape({ id: "n", question: "Inconnue.", responseType: "autre", options: [] }).kind, "legacyTyped");
});

test("the browser and the server agree on what each question is", () => {
  const kinds: Record<string, ActivityQuizQuestion["kind"]> = { matching: "match", tiles: "build", conversation: "gapText", repeat: "repeat" };
  for (const [responseType, kind] of Object.entries(kinds)) {
    const stored = { id: "q", question: "?", explanation: "", options: [], correctIndex: 0, responseType, pairs: [{ left: "a", right: "b" }, { left: "c", right: "d" }], turns: [{ speaker: "A", french: "{{g}}", english: "" }], gaps: [{ id: "g", options: ["a", "b"], correctIndex: 0 }], tokens: ["a", "b"], expectedAnswer: "a b", audioText: "a" } as unknown as ActivityQuestion;
    assert.equal(fromActivityQuestion(stored).kind, kind);
    assert.equal(shape({ id: "q", question: "?", options: [], responseType }).kind, kind);
  }
  for (const responseType of ["text", "listening_gaps"]) {
    const stored = { id: "q", question: "?", explanation: "", options: [], correctIndex: 0, responseType } as unknown as ActivityQuestion;
    assert.equal(fromActivityQuestion(stored).kind, "legacyTyped");
    assert.equal(shape({ id: "q", question: "?", options: [], responseType }).kind, "legacyTyped");
  }
});

test("a question with no stored id gets one that stays the same", () => {
  const stored = { question: "Sans identifiant", options: ["a", "b"] };
  assert.equal(activityQuestionId(stored, 3), "q3");
  assert.equal(toActivityQuizQuestion(stored, 3).id, toActivityQuizQuestion(stored, 3).id);
  assert.equal(activityQuestionId({ ...stored, id: "gardé" }, 3), "gardé");
});

test("the mixes the server sent stay as they are", () => {
  assert.deepEqual((shape(order) as { items: unknown }).items, [{ id: "b", text: "Ensuite" }, { id: "a", text: "D’abord" }]);
  assert.deepEqual((shape({ ...match, matchRight: ["z", "y"] }) as { rights: unknown }).rights, ["z", "y"]);
});

test("the public question carries no key, whatever it was given", () => {
  const given = { ...choice, correctIndex: 1, explanation: "Parce que.", feedbackRules: [], pairs: [{ left: "a", right: "b" }], expectedAnswer: "x" };
  const json = JSON.stringify(toActivityQuizQuestion(given as PublicActivityQuestion, 0));
  assert.doesNotMatch(json, /correctIndex|Parce que|feedbackRules|pairs|expectedAnswer/u);
  assert.doesNotMatch(JSON.stringify(shape({ ...gaps, gaps: [{ id: "g1", options: ["est", "a"], correctIndex: 0 } as never] })), /correctIndex/u);
});

test("a choice is stored as its option's text and read back as its index", () => {
  const question = shape(choice);
  assert.equal(answerFromStored(question, "Le soir."), 1);
  assert.equal(answerFromStored(question, " Le soir. "), 1);
  assert.equal(answerToStored(question, 1), "Le soir.");
  assert.equal(answerFromStored(question, "Une option d’une ancienne version"), undefined);
  assert.equal(answerFromStored(question, undefined), undefined);
});

test("every format reads back the string it stores", () => {
  const cases: [PublicActivityQuestion, string][] = [
    [order, JSON.stringify({ order: ["a", "b"] })],
    [classify, JSON.stringify({ categories: { i: "dit" } })],
    [match, JSON.stringify([{ left: "un bail", right: "a lease" }])],
    [gaps, JSON.stringify([{ id: "g1", answer: "est" }])],
    [tiles, "Je pars ."],
    [repeat, "repeated"],
    [typed, "ma réponse"],
  ];
  for (const [stored, text] of cases) {
    const question = shape(stored);
    const answer = answerFromStored(question, text);
    assert.notEqual(answer, undefined, stored.id);
    assert.equal(answerToStored(question, answer!), text, stored.id);
  }
});

test("opening an attempt and saving changes nothing it couldn't read", () => {
  const list = [shape(choice), shape(order)];
  const stored = { c: "Une option d’une ancienne version", o: JSON.stringify({ order: ["a", "b"] }) };
  const answers = answersFromStored(list, stored);
  assert.deepEqual(Object.keys(answers), ["o"]);
  assert.deepEqual(responsesFor(list, answers, stored), stored);
});

test("a new answer replaces the stored one, and an emptied one goes", () => {
  const list = [shape(choice), shape(repeat)];
  const stored = { c: "Le matin.", r: "repeated" };
  assert.deepEqual(responsesFor(list, { c: 1, r: false }, stored), { c: "Le soir." });
});

test("what counts as answered, in each format", () => {
  assert.equal(activityIsAnswered(shape(choice), undefined), false);
  assert.equal(activityIsAnswered(shape(choice), 0), true);
  assert.equal(activityIsAnswered(shape(order), undefined), false);
  assert.equal(activityIsAnswered(shape(order), ["a", "b"]), true);
  assert.equal(activityIsAnswered(shape(gaps), {}), false);
  assert.equal(activityIsAnswered(shape(gaps), { g1: 0 }), true);
  assert.equal(activityIsAnswered(shape(repeat), false), false);
  // Nothing can be answered any more, so it can't hold up the correction.
  assert.equal(activityIsAnswered(shape(typed), undefined), true);
});

test("numbers choose in a choice question only", () => {
  assert.equal(activityKeyAnswer(shape(choice), 2), 1);
  assert.equal(activityKeyAnswer(shape(choice), 3), undefined);
  assert.equal(activityKeyAnswer(shape(order), 1), undefined);
});

test("a browser's saved place is read carefully", () => {
  assert.deepEqual(readActivityView(JSON.stringify({ readingIndex: 2, flags: ["a", 3] })), { index: 2, flags: ["a"] });
  assert.deepEqual(readActivityView(JSON.stringify({ readingIndex: -1 })), { index: 0, flags: [] });
  assert.deepEqual(readActivityView("pas du json"), { index: 0, flags: [] });
  assert.deepEqual(readActivityView(null), { index: 0, flags: [] });
});

test("a draft only brings back answers to questions that exist", () => {
  const list = [shape(choice)];
  assert.deepEqual(readActivityDraft(JSON.stringify({ c: "Le soir.", gone: "x", n: 3 }), list), { c: "Le soir." });
  assert.equal(readActivityDraft("pas du json", list), null);
  assert.equal(readActivityDraft("[1]", list), null);
  assert.equal(readActivityDraft(null, list), null);
});

test("a match's cards stay in one order for one seed, and none beside its own clue", () => {
  const pairs = ["a", "b", "c", "d", "e"].map((right) => ({ right }));
  for (const seed of ["attempt:q1", "attempt:q2", "x", "yz"]) {
    const mixed = stableMatchRights(pairs, seed);
    assert.deepEqual(mixed, stableMatchRights(pairs, seed));
    assert.deepEqual([...mixed].sort(), ["a", "b", "c", "d", "e"]);
    mixed.forEach((right, index) => assert.notEqual(right, pairs[index].right, `${seed}: ${right}`));
  }
  assert.deepEqual(stableMatchRights([{ right: "seul" }], "x"), ["seul"]);
});

const stored = {
  choice: { id: "c", question: "Quand ?", responseType: "choice", practiceFormat: "choice", options: ["Le matin.", "Le soir."], correctIndex: 1, explanation: "Le texte dit le soir.", explanationEnglish: "In the evening." },
  order: { id: "o", question: "Dans l’ordre.", responseType: "text", practiceFormat: "typed_gap", options: [], correctIndex: 0, explanation: "", task: { kind: "chronology", items: [{ id: "a", text: "D’abord" }, { id: "b", text: "Ensuite" }], correctOrder: ["a", "b"] } },
  classify: { id: "k", question: "Classez.", responseType: "text", practiceFormat: "typed_gap", options: [], correctIndex: 0, explanation: "", task: { kind: "classification", items: [{ id: "i", text: "Un fait" }, { id: "j", text: "Un avis" }], categories: [{ id: "dit", label: "Dit" }, { id: "pas", label: "Pas dit" }], correctCategories: { i: "dit", j: "pas" } } },
  match: { id: "m", question: "Associez.", responseType: "matching", practiceFormat: "matching", options: [], correctIndex: 0, explanation: "", pairs: [{ left: "un bail", right: "a lease" }, { left: "un loyer", right: "a rent" }] },
  gaps: { id: "g", question: "Complétez.", responseType: "conversation", practiceFormat: "conversation_gaps", options: [], correctIndex: 0, explanation: "", turns: [{ speaker: "A", french: "Il {{g1}} là.", english: "" }], gaps: [{ id: "g1", options: ["a", "est"], correctIndex: 1 }] },
  tiles: { id: "t", question: "Construisez.", responseType: "tiles", practiceFormat: "sentence_builder", options: [], correctIndex: 0, explanation: "", tokens: ["Je", "pars"], expectedAnswer: "Je pars" },
  repeat: { id: "r", question: "Répétez.", responseType: "repeat", practiceFormat: "listen_repeat", options: [], correctIndex: 0, explanation: "", audioText: "Bonjour." },
  typed: { id: "x", question: "Écrivez.", responseType: "text", practiceFormat: "typed_gap", options: [], correctIndex: 0, explanation: "", expectedAnswer: "génie civil", acceptedAnswers: ["le génie civil"] },
} as unknown as Record<string, ActivityQuestion>;

test("a grade carries that format's key, for the shell's review", () => {
  const verdict = { verdict: "incorrect", comment: null } as const;
  const gradeOf = (name: string) => gradeOfItem(fromActivityQuestion(stored[name]), verdict) as Record<string, unknown>;
  assert.equal(gradeOf("choice").correctIndex, 1);
  assert.equal(gradeOf("choice").why, "Le texte dit le soir.");
  assert.equal(gradeOf("choice").whyEnglish, "In the evening.");
  assert.deepEqual(gradeOf("order").correctOrder, ["a", "b"]);
  assert.deepEqual(gradeOf("classify").correctCategories, { i: "dit", j: "pas" });
  assert.deepEqual(gradeOf("match").pairs, [{ left: "un bail", right: "a lease" }, { left: "un loyer", right: "a rent" }]);
  assert.deepEqual(gradeOf("gaps").correct, { g1: 1 });
  assert.equal(gradeOf("tiles").answer, "Je pars");
  assert.equal(gradeOf("typed").expectedAnswer, "génie civil");
  assert.deepEqual(gradeOf("typed").acceptedAnswers, ["le génie civil"]);
});

test("the correction's comment wins over the stored reason, and has no translation", () => {
  const grade = gradeOfItem(fromActivityQuestion(stored.choice), { verdict: "partial", comment: "Presque." }) as Record<string, unknown>;
  assert.equal(grade.why, "Presque.");
  assert.equal(grade.whyEnglish, undefined);
});

test("no verdict makes no grade, so nothing is claimed", () => {
  for (const verdict of ["not_recorded", "ungraded"] as const)
    assert.equal(gradeOfItem(fromActivityQuestion(stored.choice), { verdict, comment: null }), null);
});

test("an old typed question left empty reads as not kept, and stays out of the grades", () => {
  const questions = [stored.choice, stored.typed];
  const analysed = questions.map((question, index) =>
    analyseItem({
      item: fromActivityQuestion(question),
      number: index + 1,
      raw: { text: question === stored.choice ? "Le soir." : undefined },
      graded: question === stored.choice ? "correct" : null,
      stored: question === stored.choice ? undefined : { questionId: "x", verdict: "incorrect" } as never,
    }),
  );
  const { review, grades } = activityResultsFrom(questions, analysed);
  assert.equal(review[1].verdict, "not_recorded");
  assert.equal(grades.x, undefined);
  assert.ok(grades.c);
});

test("a question that can't be read doesn't stop the others", () => {
  const broken = { id: "b", question: "?", responseType: "matching" } as unknown as ActivityQuestion;
  const analysed = [stored.choice, broken].map((question, index) => ({
    ...analyseItem({ item: fromActivityQuestion(stored.choice), number: index + 1, raw: { text: "Le soir." }, graded: "correct" }),
    id: question.id,
  }));
  const { grades, review } = activityResultsFrom([stored.choice, broken], analysed);
  assert.equal(review.length, 2);
  assert.ok(grades.c);
  assert.equal(grades.b, undefined);
});

test("the screen's old question parts are gone, and it stays on the shared ones", () => {
  const screen = fs.readFileSync("src/components/flashcards/ScheduledActivities.tsx", "utf8");
  const quiz = fs.readFileSync("src/components/flashcards/ActivityQuiz.tsx", "utf8");
  assert.match(screen, /<ActivityQuiz\b/u);
  assert.match(quiz, /<QuizShell\b/u);
  assert.match(quiz, /<QuizResults\b/u);
  for (const gone of ["revision-answer-option", "revision-quiz", "lesson-quiz", "InteractivePracticeAnswer", "changeAnswer", "QuizOptionText", "ListeningTaskAnswer", "readingIndex"])
    assert.doesNotMatch(screen, new RegExp(gone, "u"), gone);
  // The override that made "correct" look purple or green.
  assert.doesNotMatch(screen, /"--green"|"--soft"|"--green-strong"|"--soft-strong"/u);
  for (const file of ["QuizResults", "QuizOptionText", "QuizQuestionText", "GrammarQuestionPrompt", "VocabularyQuestionPrompt", "ListeningTaskAnswer"])
    assert.ok(!fs.existsSync(`src/components/flashcards/${file}.tsx`), file);
});

test("real vocabulary shapes all open", () => {
  for (const [index, question] of (vocabularyFive as PublicActivityQuestion[]).entries()) {
    const shaped = toActivityQuizQuestion(question, index);
    assert.notEqual(shaped.kind, "legacyTyped", question.id);
    assert.equal(shaped.prompt.text, question.question);
  }
});

test("generation offers click formats only, and an old saved choice can't bring a typed one back", () => {
  for (const typed of typedPracticeFormats) assert.equal((practiceFormats as readonly string[]).includes(typed), false, typed);
  assert.equal(clickPracticeFormats("typed_gap"), "mixed");
  assert.equal(clickPracticeFormats("fill_blank,matching,correction"), "matching");
  assert.equal(clickPracticeFormats("choice,matching"), "choice,matching");
  assert.equal(clickPracticeFormats("mixed"), "mixed");
  assert.equal(clickPracticeFormats("translation,dialogue,listening_gaps,transformation"), "mixed");
  for (const format of ["mixed", "typed_gap", "matching,translation"]) {
    const prompt = interactivePrompt(format);
    assert.doesNotMatch(prompt, /responseType=text;|responseType=text,|responseType=listening_gaps[;,]|réponse tapée|Pour listening_gaps|Pour repair|Pour typed_gap|Pour translation/u, format);
    assert.match(prompt, /RÉPONSES PAR CLIC UNIQUEMENT|FORMATS SÉLECTIONNÉS/u, format);
  }
  assert.deepEqual(studioQuizAuthoringFormats("mixed", 6).split(","), ["choice", "sentence_builder", "matching"]);
});

test("a generated typed question is refused in every format's check", () => {
  const typed = (responseType: string, practiceFormat: string) => ({ responseType, practiceFormat, options: [], question: "Écrivez.", expectedAnswer: "x" }) as unknown as InteractiveQuestion;
  for (const format of ["mixed", "typed_gap", "translation", "choice,typed_gap"]) {
    assert.equal(matchesRequestedFormat(typed("text", "typed_gap"), format), false, format);
    assert.equal(matchesRequestedFormat(typed("listening_gaps", "listening_gaps"), format), false, format);
  }
  assert.equal(matchesRequestedFormat({ responseType: "choice", options: ["a", "b"] } as unknown as InteractiveQuestion, "mixed"), true);
});

test("the lesson's quiz prompt asks for nothing to type", () => {
  const prompt = grammarExercisePrompt({
    lesson: { titleFrench: "Le subjonctif", level: "B1", summaryFrench: "", objectiveFrench: "", ruleFrench: "", formula: "", formationSteps: [], examples: [], commonMistakes: [], pitfalls: [], conjugationTables: [] },
    format: "mixed",
    count: 4,
  } as never);
  assert.match(prompt, /RÉPONSES PAR CLIC UNIQUEMENT/u);
  assert.doesNotMatch(prompt, /Pour typed_gap|Pour repair|transformation et dialogue|lacunes et correction|demande la phrase complète corrigée/u);
});

test("a new activity can't hold a question that can only be read", () => {
  const reading = real.readingTyped.exercise;
  assert.throws(() => validateActivityExercise(reading), /aucune réponse à saisir/u);
  const clicks = real.reading.exercise;
  assert.equal(validateActivityExercise(clicks).format, "reading");

  const practice = real.interactive.exercise as unknown as { questions: Record<string, unknown>[] };
  assert.equal(validateActivityExercise(practice).format, "interactive");
  for (const practiceFormat of ["typed_gap", "repair", "transform", "translation", "dialogue"]) {
    const questions = [{ ...practice.questions[1], id: "ecrite", practiceFormat, responseType: "text", options: [], expectedAnswer: "Une réponse." }, ...practice.questions.slice(1)];
    assert.throws(() => validateActivityExercise({ ...practice, questions }), /Réponses par clic uniquement/u, practiceFormat);
  }
});

test("a sorting task stays allowed: it is clicked, and only stored as typed_gap", () => {
  const listening = real.listening.exercise as unknown as { questions: { task?: unknown; responseType?: string; practiceFormat?: string }[] };
  const sorted = listening.questions.filter((question) => question.task);
  assert.ok(sorted.length);
  for (const question of sorted) assert.equal(question.practiceFormat, "typed_gap");
  const withoutTyped = { ...listening, questions: listening.questions.filter((question) => question.task || question.responseType === "choice") };
  assert.equal(validateActivityExercise(withoutTyped).format, "listening");
  assert.throws(() => validateActivityExercise(listening), /Réponses par clic uniquement/u);
});

test("old stored typed questions still open", () => {
  for (const exercise of [real.readingTyped.exercise, real.listening.exercise])
    assert.equal(readExercise({ generatedJson: JSON.stringify(exercise) }).status, "readable");
});
