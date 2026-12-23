// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { attemptProgress } from "../src/lib/server/attempt-progress";
import games from "./fixtures/ateliers";
import quizzes from "./fixtures/real-activity-exercises.json";

const row = (id: string, status: string, exercise: unknown, responses: unknown = {}, feedback: unknown = null) => ({ id, status, generatedJson: exercise ? JSON.stringify(exercise) : "", responseJson: JSON.stringify(responses), feedbackJson: feedback ? JSON.stringify(feedback) : "", writingPromptId: null });
const reading = (quizzes as { reading: { exercise: { questions: { id: string }[] } } }).reading.exercise;
const one = async (...input: Parameters<typeof row>) => (await attemptProgress([row(...input)])).get(input[0])!;

test("a quiz: what is answered, then what was right", async () => {
  const ids = reading.questions.map((question) => question.id), blank = await one("a", "in_progress", reading);
  assert.deepEqual(blank.turns, ids.map(() => ""));
  // An answer opened and left empty doesn't count.
  const begun = await one("b", "in_progress", reading, { [ids[0]]: "Oui", [ids[1]]: '{"order":[]}' });
  assert.deepEqual(begun.turns.slice(0, 2), ["answered", ""]);
  const done = await one("c", "completed", reading, {}, { answers: ids.map((questionId, index) => ({ questionId, verdict: index ? "correct" : "incorrect" })) });
  assert.equal(done.turns[0], "wrong");
  assert.deepEqual(done.score, { right: ids.length - 1, total: ids.length });
});
test("a workshop: every round while it goes on, the scored ones once finished", async () => {
  const right = { answer: "0", right: true, helped: false }, wrong = { ...right, right: false };
  const going = await one("a", "in_progress", games.film, { answers: { "d1.0": right, "p1.0": right, "p1.1": wrong } });
  assert.equal(going.turns.length, 7);
  assert.deepEqual(going.turns.slice(0, 4), ["right", "", "partial", ""]);
  const done = await one("b", "completed", games.film, { answers: Object.fromEntries(["d1.0", "d2.0", "p1.0", "p1.1", "p2.0", "p2.1", "p3.0", "p3.1", "u1.0", "u2.0"].map((key) => [key, key === "u2.0" ? wrong : right])) });
  assert.deepEqual(done.score, { right: 4, total: 5 });
});
test("one that can't be read has nothing to show", async () => {
  assert.deepEqual(await one("a", "failed", null), { turns: [] });
});
