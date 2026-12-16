// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { db } from "../src/lib/db";
import { POST } from "../src/app/api/practice/route";
import { readQuizMeta, repeatedAttempt } from "../src/lib/quiz-attempts";

// /api/practice `answer`: the same answer sent twice, with the shell's count of earlier tries, is one try.

const choice = (id: string) => ({
  id,
  question: `Quelle réponse convient à ${id} ?`,
  responseType: "choice",
  options: ["La bonne", "Une autre"],
  correctIndex: 0,
  explanation: "La bonne est juste.",
});
const typed = {
  id: "typed",
  question: "Complétez : Il a réussi ____ votre soutien.",
  responseType: "text",
  expectedAnswer: "grâce à",
  options: [],
  correctIndex: 0,
  explanation: "La cause est positive.",
};
const seed = (questions: object[]) =>
  db.practiceSession.create({
    data: { kind: "grammar", reference: "test", status: "in_progress", questionsJson: JSON.stringify(questions) },
  });
const send = async (body: Record<string, unknown>) => {
  const response = await POST(new Request("http://local/api/practice", { method: "POST", body: JSON.stringify({ action: "answer", ...body }) }));
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
};
const stored = async (sessionId: string) => {
  const session = await db.practiceSession.findUniqueOrThrow({ where: { id: sessionId } });
  return { session, events: readQuizMeta(session.metaJson).quizAttempts, rows: await db.practiceAnswer.findMany({ where: { sessionId } }) };
};

test("a second identical post returns the stored try and adds nothing", async () => {
  const session = await seed([choice("a"), choice("b")]);
  const first = await send({ sessionId: session.id, questionId: "a", answer: 1, attempt: 0 });
  const second = await send({ sessionId: session.id, questionId: "a", answer: 1, attempt: 0 });
  assert.equal(first.attemptNumber, 1);
  assert.equal(second.attemptNumber, 1);
  assert.equal(second.attemptId, first.attemptId);
  assert.equal(second.questionRevision, first.questionRevision);
  assert.deepEqual(second, first);
  const { session: after, events, rows } = await stored(session.id);
  assert.equal(events.length, 1);
  assert.equal(rows.length, 1);
  assert.equal(after.score, 0);
});

test("posts at the same moment are one try too", async () => {
  const session = await seed([choice("a")]);
  const replies = await Promise.all([0, 1, 2, 3].map(() => send({ sessionId: session.id, questionId: "a", answer: 0, attempt: 0 })));
  const { events, rows, session: after } = await stored(session.id);
  assert.equal(events.length, 1, "one event in the log");
  assert.equal(rows.length, 1);
  assert.equal(after.score, 1);
  assert.equal(after.status, "completed");
  for (const reply of replies) {
    assert.equal(reply.attemptNumber, 1);
    assert.equal(reply.attemptId, events[0].id);
  }
});

test("a real retry is a new try, and sending either try again repeats it without rewriting the saved answer", async () => {
  const session = await seed([choice("a"), choice("b")]);
  const wrong = await send({ sessionId: session.id, questionId: "a", answer: 1, attempt: 0 });
  const right = await send({ sessionId: session.id, questionId: "a", answer: 0, attempt: 1 });
  assert.equal(right.attemptNumber, 2);
  assert.notEqual(right.attemptId, wrong.attemptId);
  assert.equal(right.firstAttemptCorrect, false);
  assert.equal(right.correct, true);
  // The reply of the second try arrives twice, and a late copy of the first one after it.
  const again = await send({ sessionId: session.id, questionId: "a", answer: 0, attempt: 1 });
  const late = await send({ sessionId: session.id, questionId: "a", answer: 1, attempt: 0 });
  assert.equal(again.attemptId, right.attemptId);
  assert.equal(again.attemptNumber, 2);
  assert.equal(late.attemptId, wrong.attemptId);
  assert.equal(late.attemptNumber, 1);
  assert.equal(late.firstAttemptCorrect, false);
  const { events, rows, session: after } = await stored(session.id);
  assert.equal(events.length, 2);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].answer, 0, "the saved answer is still the latest try");
  assert.equal(rows[0].correct, true);
  assert.equal(after.score, 1);
});

test("callers that send no count behave as before: every post is a try", async () => {
  const session = await seed([choice("a")]);
  const first = await send({ sessionId: session.id, questionId: "a", answer: 1 });
  const second = await send({ sessionId: session.id, questionId: "a", answer: 1 });
  assert.equal(first.attemptNumber, 1);
  assert.equal(second.attemptNumber, 2);
  assert.notEqual(second.attemptId, first.attemptId);
  assert.equal((await stored(session.id)).events.length, 2);
});

test("a count that is behind but carries another answer is a new try, not the stored one", async () => {
  const session = await seed([choice("a")]);
  await send({ sessionId: session.id, questionId: "a", answer: 1, attempt: 0 });
  const next = await send({ sessionId: session.id, questionId: "a", answer: 0, attempt: 0 });
  assert.equal(next.attemptNumber, 2);
  assert.equal(next.correct, true);
  const { events, rows } = await stored(session.id);
  assert.equal(events.length, 2);
  assert.equal(rows[0].correct, true);
});

test("a count that is ahead of the log is a new try", async () => {
  const session = await seed([choice("a")]);
  await send({ sessionId: session.id, questionId: "a", answer: 1, attempt: 0 });
  const next = await send({ sessionId: session.id, questionId: "a", answer: 1, attempt: 3 });
  assert.equal(next.attemptNumber, 2);
  assert.equal((await stored(session.id)).events.length, 2);
});

test("typed answers repeat by their text", async () => {
  const session = await seed([typed]);
  const first = await send({ sessionId: session.id, questionId: "typed", responseText: "grâce à", attempt: 0 });
  const second = await send({ sessionId: session.id, questionId: "typed", responseText: "grâce à", attempt: 0 });
  const other = await send({ sessionId: session.id, questionId: "typed", responseText: "à cause de", attempt: 1 });
  assert.equal(second.attemptId, first.attemptId);
  assert.equal(other.attemptNumber, 2);
  assert.equal((await stored(session.id)).events.length, 2);
});

test("an old session whose first answer predates the log still counts its tries once", async () => {
  const session = await seed([choice("a")]);
  await db.practiceAnswer.create({ data: { sessionId: session.id, questionId: "a", answer: 1, correct: false } });
  const first = await send({ sessionId: session.id, questionId: "a", answer: 0, attempt: 1 });
  const second = await send({ sessionId: session.id, questionId: "a", answer: 0, attempt: 1 });
  assert.equal(first.attemptNumber, 2, "the stand-in for the old answer is try one");
  assert.equal(second.attemptId, first.attemptId);
  const { events } = await stored(session.id);
  assert.equal(events.length, 2);
  assert.equal(events[0].legacy, true);
  // The stand-in itself is never "repeated": a stale count of 0 with the old answer is a new try.
  const stale = await send({ sessionId: session.id, questionId: "a", answer: 1, attempt: 0 });
  assert.equal(stale.attemptNumber, 3);
});

test("the pure rule: no count, no log, another question or another revision is never a repeat", () => {
  const event = {
    id: "e",
    questionId: "a",
    questionRevision: "r",
    createdAt: "",
    answer: 1,
    correct: false,
    verdict: "incorrect" as const,
    gradingVersion: "v",
    questionSnapshot: {} as never,
  };
  const meta = JSON.stringify({ quizAttempts: [event] });
  assert.ok(repeatedAttempt(meta, "a", 0, 1, undefined, "r"));
  assert.equal(repeatedAttempt(meta, "a", undefined, 1, undefined, "r"), undefined);
  assert.equal(repeatedAttempt(null, "a", 0, 1, undefined, "r"), undefined);
  assert.equal(repeatedAttempt(meta, "b", 0, 1, undefined, "r"), undefined);
  assert.equal(repeatedAttempt(meta, "a", 0, 1, undefined, "other"), undefined);
  assert.equal(repeatedAttempt(meta, "a", 0, 1, "texte", "r"), undefined);
});
