import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { db } from "../src/lib/db";
import { activityAttemptView, evaluateActivityAttempt, saveActivityResponses } from "../src/lib/server/scheduled-activities";
import real from "./fixtures/real-activity-exercises.json";

const typed = (id: string, expected: string) => ({
  id,
  question: `Reformulez la phrase ${id}.`,
  practiceFormat: "transform",
  responseType: "text",
  expectedAnswer: expected,
  options: [],
  correctIndex: 0,
  explanation: "Cette formulation conserve le sens.",
});
const choice = (id: string) => ({
  id,
  question: `Quelle réponse convient à ${id} ?`,
  practiceFormat: "choice",
  responseType: "choice",
  options: ["La bonne", "Une autre", "La troisième", "La dernière"],
  correctIndex: 0,
  explanation: "Le document le dit.",
});
const exercise = {
  format: "interactive",
  title: "Une pratique ancienne",
  instructions: "Répondez à chacune des questions.",
  questions: [choice("q0"), choice("q1"), typed("x", "Nous protégeons la forêt.")],
};

async function seed() {
  const activity = { id: `a-${randomUUID()}`, skill: "vocabulary", title: "Activité", minutes: 10, learningStage: "application", cefrLevel: "B1" };
  const schedule = await db.studySchedule.create({
    data: { title: "Parcours", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-11-01", endDate: "2026-12-01", profileJson: "{}", summaryJson: "{}" },
  });
  const row = await db.scheduledActivityAttempt.create({
    data: { requestId: randomUUID(), scheduleId: schedule.id, activityId: activity.id, activityJson: JSON.stringify(activity), format: "interactive", generatedJson: JSON.stringify(exercise), status: "in_progress", provider: "gemini" },
  });
  const session = await db.practiceSession.create({
    data: { kind: "scheduled_activity", reference: row.id, status: "in_progress", questionsJson: JSON.stringify(exercise.questions), questionCount: exercise.questions.length },
  });
  await db.scheduledActivityAttempt.update({ where: { id: row.id }, data: { practiceSessionId: session.id } });
  return row.id;
}
const correction = {
  summary: "Un bilan complet de cette pratique.",
  nextStep: "Relisez le document avant de reprendre.",
  // The model is told the typed answer is blank, but says otherwise here: the app must not believe it.
  answers: exercise.questions.map((question) => ({
    questionId: question.id,
    verdict: "correct",
    correction: "expectedAnswer" in question ? question.expectedAnswer : question.options[question.correctIndex],
    explanation: "Cette réponse suit ce que dit le document.",
    alternatives: [],
  })),
};

test("an open attempt sends no key and no results", async () => {
  const id = await seed();
  const view = await activityAttemptView(id);
  assert.equal(view.results, null);
  assert.equal(view.feedback, null);
  assert.doesNotMatch(JSON.stringify(view.exercise), /expectedAnswer|correctIndex|correctOrder|correctCategories|"pairs"/u);
});

test("an old typed question left empty can't hold up the correction, and isn't believed to be right", async () => {
  const id = await seed();
  await saveActivityResponses(id, { q0: "La bonne", q1: "Une autre" }, 0);
  const { attempt } = await evaluateActivityAttempt(id, "gemini", undefined, async () =>
    JSON.stringify({ ...correction, answers: correction.answers.map((answer) => (answer.questionId === "q1" ? { ...answer, verdict: "incorrect" } : answer)) }),
  );
  assert.equal(attempt.status, "completed");
  const stored = attempt.feedback as { answers: { questionId: string; verdict: string }[] };
  assert.equal(stored.answers.find((answer) => answer.questionId === "x")?.verdict, "incorrect");
  // Results say what happened: not kept, outside the score.
  const review = attempt.results!.review;
  assert.deepEqual(review.map((item) => item.verdict), ["correct", "incorrect", "not_recorded"]);
  assert.equal(attempt.results!.grades.x, undefined);
  // The key points at the option in the position the learner saw it, which the attempt mixes.
  const shown = attempt.exercise as unknown as { questions: { options: string[] }[] };
  assert.equal(shown.questions[0].options[(attempt.results!.grades.q0 as { correctIndex: number }).correctIndex], "La bonne");
});

test("in a reading attempt too, where nothing else marks it", async () => {
  // A real stored exercise: three choices and one typed question.
  const reading = real.readingTyped.exercise as unknown as { questions: { id: string; responseType: string; options: string[]; correctIndex: number }[] };
  const clicked = reading.questions.filter((question) => question.responseType === "choice");
  const left = reading.questions.find((question) => question.responseType === "text")!;
  const id = await seed();
  await db.scheduledActivityAttempt.update({ where: { id }, data: { format: "reading", generatedJson: JSON.stringify(reading) } });
  await saveActivityResponses(id, Object.fromEntries(clicked.map((question) => [question.id, question.options[question.correctIndex]])), 0);
  const { attempt } = await evaluateActivityAttempt(id, "gemini", undefined, async () =>
    JSON.stringify({
      ...correction,
      answers: reading.questions.map((question) => ({ questionId: question.id, verdict: "correct", correction: "La réponse attendue.", explanation: "Cette réponse suit ce que dit le document.", alternatives: [] })),
    }),
  );
  const stored = attempt.feedback as { answers: { questionId: string; verdict: string }[] };
  assert.equal(stored.answers.find((answer) => answer.questionId === left.id)?.verdict, "incorrect");
  assert.equal(attempt.results!.review.find((item) => item.id === left.id)?.verdict, "not_recorded");
});

test("a question still clickable must be answered before the correction", async () => {
  const id = await seed();
  await saveActivityResponses(id, { q0: "La bonne" }, 0);
  await assert.rejects(evaluateActivityAttempt(id, "gemini", undefined, async () => JSON.stringify(correction)), /Répondez à toutes les questions/u);
});

test("a typed answer already saved is corrected as before", async () => {
  const id = await seed();
  await saveActivityResponses(id, { q0: "La bonne", q1: "La bonne", x: "Nous protégeons le bois." }, 0);
  const { attempt } = await evaluateActivityAttempt(id, "gemini", undefined, async () => JSON.stringify(correction));
  const stored = attempt.feedback as { answers: { questionId: string; verdict: string }[] };
  assert.equal(stored.answers.find((answer) => answer.questionId === "x")?.verdict, "correct");
  assert.equal(attempt.results!.review[2].verdict, "correct");
  assert.equal((attempt.results!.grades.x as { expectedAnswer?: string }).expectedAnswer, "Nous protégeons la forêt.");
});
