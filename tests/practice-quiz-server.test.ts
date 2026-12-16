// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { db } from "../src/lib/db";
import { answerPractice, resumePracticeAudio } from "../src/lib/practice";
import { loadAnswerAnalysis } from "../src/lib/server/answer-analysis";

const typed = {
  id: "typed",
  question: "Complétez : Il a réussi ____ votre soutien.",
  responseType: "text",
  expectedAnswer: "grâce à",
  options: [],
  correctIndex: 0,
  explanation: "La cause est positive.",
};
const choice = (id: string) => ({
  id,
  question: `Quelle réponse convient à ${id} ?`,
  responseType: "choice",
  options: ["La bonne", "Une autre"],
  correctIndex: 0,
  explanation: "La bonne est juste.",
});

const seed = (questions: object[]) =>
  db.practiceSession.create({
    data: { kind: "grammar", reference: "test", status: "in_progress", questionsJson: JSON.stringify(questions) },
  });

test("a typed question left unanswered stays out of the count, and the session still completes", async () => {
  const session = await seed([choice("a"), typed, choice("b")]);
  await answerPractice(session.id, "a", 0);
  assert.equal((await db.practiceSession.findUniqueOrThrow({ where: { id: session.id } })).status, "in_progress");
  await answerPractice(session.id, "b", 1);
  const done = await db.practiceSession.findUniqueOrThrow({ where: { id: session.id } });
  assert.equal(done.status, "completed");
  assert.ok(done.completedAt);
  assert.equal(done.questionCount, 2);
  assert.equal(done.score, 1);
  const analysis = await loadAnswerAnalysis("practice", session.id);
  assert.deepEqual(
    analysis.questions.map((question) => question.verdict),
    ["correct", "not_recorded", "incorrect"],
  );
});

test("a typed answer already given still counts, and old sessions read as they were", async () => {
  const session = await seed([choice("a"), typed]);
  await answerPractice(session.id, "typed", undefined, "malgré");
  assert.equal((await db.practiceSession.findUniqueOrThrow({ where: { id: session.id } })).status, "in_progress");
  await answerPractice(session.id, "a", 0);
  const done = await db.practiceSession.findUniqueOrThrow({ where: { id: session.id } });
  assert.equal(done.status, "completed");
  assert.equal(done.questionCount, 2);
  const view = await resumePracticeAudio(session.id);
  assert.equal(view.recorded.typed.responseText, "malgré");
  assert.equal(view.recorded.typed.feedback.correct, false);
  assert.equal(view.recorded.a.feedback.correct, true);
});

test("click questions all need an answer", async () => {
  const session = await seed([choice("a"), choice("b")]);
  await answerPractice(session.id, "a", 0);
  const open = await db.practiceSession.findUniqueOrThrow({ where: { id: session.id } });
  assert.equal(open.status, "in_progress");
  assert.equal(open.questionCount, 2);
});
