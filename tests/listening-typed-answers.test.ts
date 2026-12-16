// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { modernListeningExercise as exercise } from "./fixtures/listening-modern";
import { listeningActivity } from "./fixtures/listening-activity";
import { validateNewListeningExercise } from "../src/lib/schedule/listening-quality";
import { listeningGenerationPrompt } from "../src/lib/schedule/listening-content";

// Live measure of 5 Nov: 5 drafts held a chronology question the reviewer called a typed answer
// (typed_gap). The app stores a clickable ordering as typed_gap + text + task, so a typed_gap
// question WITHOUT a task is the real defect, and the code now refuses it before the reviewer.
const orderQuestion = exercise.questions.find((q) => q.id === "order")!;
const withOrder = (change: (q: typeof orderQuestion) => unknown) => ({
  ...exercise,
  questions: exercise.questions.map((q) => (q.id === "order" ? change(q) : q)),
}) as typeof exercise;
const withoutTask = (q: typeof orderQuestion) => {
  const { task: _task, ...rest } = q;
  return rest;
};

test("a clickable ordering (typed_gap with a chronology task) is accepted", () => {
  assert.equal(orderQuestion.practiceFormat, "typed_gap");
  assert.ok(orderQuestion.task);
  assert.doesNotThrow(() => validateNewListeningExercise(exercise, listeningActivity as never, []));
});

for (const [label, change] of [
  ["a typed answer with no task", withoutTask],
  ["a typed_gap question that claims to be a choice and has no task", (q: typeof orderQuestion) => ({ ...withoutTask(q), responseType: "choice", options: ["a", "b", "c", "d"], correctIndex: 0 })],
  ["a typed_gap question with no options and no task", (q: typeof orderQuestion) => ({ ...withoutTask(q), responseType: "choice" })],
] as const)
  test(`${label} is refused before any review, with the way to fix it`, () => {
    assert.throws(
      () => validateNewListeningExercise(withOrder(change), listeningActivity as never, []),
      (error: Error) =>
        /^missionFit : aucune réponse à saisir/.test(error.message) &&
        /order/.test(error.message) &&
        /task\.kind="chronology"/.test(error.message) &&
        /QCM de quatre options/.test(error.message),
    );
  });

test("the drafting prompt says a typed_gap question needs a task", () => {
  for (const listeningQuestionMode of ["mixed", undefined] as const)
    assert.match(
      listeningGenerationPrompt({ ...listeningActivity, listeningQuestionMode } as never, [], "v"),
      /typed_gap sans task est refusée/,
    );
});
