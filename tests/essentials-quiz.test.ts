// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { db } from "../src/lib/db";
import {
  essentialSection,
  restoreEssentials,
  toEssentialGrade,
  toEssentialQuestion,
  typeLabels,
  type EssentialQuestion,
  type EssentialSession,
} from "../src/components/vocabulary/essentials-quiz";
import { answerRevision, finishRevision, getRevisionSession } from "../src/lib/revision";
import { essentialsResults } from "../src/lib/server/essentials-results";
import { ESSENTIAL_TOPICS, startEssentialSession } from "../src/lib/vocabulary-essentials";

const question = (id: string, answer: EssentialQuestion["answer"] = null): EssentialQuestion => ({
  id,
  kind: "essentials",
  responseType: "choice",
  questionType: "phrase_completion",
  title: "Question",
  topicId: "nombres-cardinaux",
  topicTitle: "Nombres cardinaux",
  cefrLevel: "A1",
  question: `Complétez ${id}.`,
  questionEnglish: `Complete ${id}.`,
  options: ["un", "deux", "trois", "quatre"],
  optionsEnglish: ["one", "two", "three", "four"],
  correctIndex: 2,
  expectedAnswer: "trois",
  explanation: "Trois vient après deux.",
  answer,
});
const session = (questions: EssentialQuestion[]): EssentialSession => ({
  id: "s1",
  kind: "essentials",
  status: "in_progress",
  createdAt: new Date().toISOString(),
  completedAt: null,
  questionCount: questions.length,
  score: 0,
  durationSeconds: null,
  meta: { topicTitles: ["Nombres cardinaux"], practiceSource: "curated" },
  questions,
});

test("an Essentials question for the shell holds no key and no explanation", () => {
  const shown = toEssentialQuestion(question("a", { selected: 0, responseText: null, correct: false, revealed: false }));
  const text = JSON.stringify(shown);
  assert.deepEqual(shown.options, ["un", "deux", "trois", "quatre"]);
  assert.equal(shown.prompt.text, "Complétez a.");
  assert.equal(shown.prompt.textEnglish, "Complete a.");
  assert.equal(shown.prompt.section, "Phrase à compléter · Nombres cardinaux");
  assert.ok(!/correctIndex|expectedAnswer|explanation|trois vient/iu.test(text), text);
});

test("the line above a question names its kind and its notion, and says Question for an unknown kind", () => {
  assert.equal(essentialSection({ questionType: "best_reply", topicTitle: "Espace" }), "Réponse naturelle · Espace");
  assert.equal(essentialSection({ questionType: "unknown", topicTitle: "Espace" }), "Question · Espace");
  assert.equal(essentialSection({ topicTitle: "" }), "Question");
  assert.ok(Object.keys(typeLabels).length >= 12);
});

test("a grade tells the right answer once a choice is made, and says whether it was right", () => {
  assert.deepEqual(toEssentialGrade({ correct: true, correctIndex: 2, explanation: "Parce que." }), { verdict: "correct", correctIndex: 2, why: "Parce que." });
  assert.deepEqual(toEssentialGrade({ correct: false, correctIndex: 1, explanation: "  " }), { verdict: "incorrect", correctIndex: 1 });
});

test("a stored session opens on its first question left, with the choices and grades already made", () => {
  const restored = restoreEssentials(
    session([
      question("a", { selected: 2, responseText: null, correct: true, revealed: false }),
      question("b", { selected: 0, responseText: null, correct: false, revealed: false }),
      question("c"),
      question("d"),
    ]),
  );
  assert.deepEqual(restored.answers, { a: 2, b: 0 });
  assert.equal(restored.index, 2);
  assert.equal(restored.grades.a.verdict, "correct");
  assert.equal(restored.grades.b.verdict, "incorrect");
  assert.equal(restored.grades.b.correctIndex, 2);
  assert.equal(restored.grades.c, undefined);
});

test("a session with everything answered opens on its last question; a revealed or odd answer is no choice", () => {
  const all = restoreEssentials(
    session([question("a", { selected: 1, responseText: null, correct: false, revealed: false }), question("b", { selected: 2, responseText: null, correct: true, revealed: false })]),
  );
  assert.equal(all.index, 1);
  const odd = restoreEssentials(
    session([
      question("a", { selected: -1, responseText: null, correct: false, revealed: true }),
      question("b", { selected: 9, responseText: null, correct: false, revealed: false }),
    ]),
  );
  assert.deepEqual(odd.answers, {});
  assert.equal(odd.index, 0);
});

test("the old quiz and review screens, and their styles, are gone", () => {
  const hub = fs.readFileSync("src/components/vocabulary/words/EssentialsScreen.tsx", "utf8");
  const css = fs.readFileSync("src/app/globals.css", "utf8");
  for (const old of ["essentials-quiz-", "essentials-quiz panel", "essentials-review", "essentials-option", "essentials-question", "essentials-dialog", "submitAnswer", "editingAnswer"])
    assert.ok(!hub.includes(old), `${old} left in the hub`);
  for (const old of [".essentials-quiz", ".essentials-review", ".essentials-option", ".essentials-question", ".essentials-close-dialog", ".essentials-edit-answer", ".essentials-answer-feedback"])
    assert.ok(!css.includes(old), `${old} left in the styles`);
  assert.ok(css.includes(".essentials-study-header"), "the browse styles stay");
});

test("every curated Essentials session opens, is answered, finishes and reads back as results, on the real catalogue", async () => {
  assert.ok(ESSENTIAL_TOPICS.length >= 12);
  let answered = 0;
  for (const topic of ESSENTIAL_TOPICS) {
    const started = await startEssentialSession({ topicId: topic.id, source: "curated", count: 5, provider: "manual" });
    assert.ok("session" in started && started.session, topic.id);
    const opened = started.session as unknown as EssentialSession;
    assert.deepEqual(restoreEssentials(opened).answers, {});
    assert.equal(opened.questions.length, topic.drills.length);
    for (const item of opened.questions) {
      // Before an answer, the public question has no key.
      assert.ok(!("correctIndex" in item) && !("expectedAnswer" in item) && !("explanation" in item), `${topic.id} leaks a key`);
      const shell = toEssentialQuestion(item);
      assert.equal(shell.options.length, 4);
      assert.ok(shell.prompt.text.length > 0);
    }
    // First learn each key by answering, then answer wrong on the first and right on the others.
    const keys: Record<string, number> = {};
    for (const item of opened.questions) keys[item.id] = (await answerRevision({ sessionId: opened.id, questionId: item.id, answer: 0 })).correctIndex;
    for (const [index, item] of opened.questions.entries()) {
      const pick = index === 0 ? (keys[item.id] + 1) % 4 : keys[item.id];
      await answerRevision({ sessionId: opened.id, questionId: item.id, answer: pick });
      answered++;
    }
    const mid = (await getRevisionSession(opened.id, true)) as unknown as EssentialSession;
    const back = restoreEssentials(mid);
    assert.equal(Object.keys(back.answers).length, opened.questions.length);
    assert.equal(back.grades[opened.questions[0].id].verdict, "incorrect");
    assert.equal(back.grades[opened.questions[1].id].verdict, "correct");
    assert.equal(await essentialsResults(opened.id), null, "no results before the session is over");
    await finishRevision(opened.id);
    const results = await essentialsResults(opened.id);
    assert.ok(results, topic.id);
    assert.equal(results.review.length, opened.questions.length);
    assert.equal(results.review[0].verdict, "incorrect");
    assert.ok(results.review.slice(1).every((entry) => entry.verdict === "correct"), topic.id);
    for (const item of opened.questions) assert.ok(results.grades[item.id]?.correctIndex === keys[item.id], `${topic.id}: key of ${item.id}`);
    // Finishing twice is harmless, and the results read back the same.
    await finishRevision(opened.id);
    assert.deepEqual(
      (await essentialsResults(opened.id))?.review.map((entry) => entry.verdict),
      results.review.map((entry) => entry.verdict),
    );
  }
  assert.ok(answered > 40);
  console.log(`essentials catalogue run: ${ESSENTIAL_TOPICS.length} topics, ${answered} questions answered, finished and read back`);
});

test("results exist only for a finished Essentials session", async () => {
  assert.equal(await essentialsResults("no-such-session"), null);
  const other = await db.practiceSession.create({ data: { kind: "grammar", reference: "x", status: "completed", questionsJson: "[]", questionCount: 0 } });
  assert.equal(await essentialsResults(other.id), null);
});
