// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  STUDIO_LESSONS,
  STUDIO_PILLARS,
} from "../src/lib/grammar-lab/studio-fixtures";
import { annotationRange } from "../src/lib/grammar-lab/schema";
import { gradeInteractiveAnswer } from "../src/lib/interactive-practice";
import {
  studioQuestions,
  createStudioQuizAdapter,
} from "../src/lib/grammar-lab/studio-practice";

test("studio examples have valid concept spans, distinct corrections and answer feedback", () => {
  assert.deepEqual(
    STUDIO_PILLARS.map((pillar) => pillar.label),
    [
      "Situation",
      "Construction",
      "Repères",
      "Comparaison",
      "Pièges",
      "Usage réel",
      "À vous",
      "Exemples",
    ],
  );
  assert.equal(
    new Set(STUDIO_LESSONS.map((l) => l.situation.graphic?.type)).size,
    3,
  );
  for (const lesson of STUDIO_LESSONS) {
    const concepts = new Set(lesson.concepts.map((c) => c.id));
    const sentences = [
      ...lesson.situation.dialogue.map((x) => x.sentence),
      ...lesson.construction.formulas.map((x) => x.example),
      ...lesson.signals.items.map((x) => x.example),
      ...lesson.contrast.items.map((x) => x.sentence),
      ...lesson.traps.items.map((x) => x.after),
      ...lesson.usage.items.map((x) => x.sentence),
    ];
    for (const sentence of sentences)
      for (const annotation of sentence.annotations) {
        assert.ok(concepts.has(annotation.conceptId));
        assert.ok(
          annotationRange(sentence, annotation),
          `${lesson.id}: ${annotation.text}`,
        );
      }
    for (const trap of lesson.traps.items)
      assert.notEqual(trap.before, trap.after.text);
    assert.equal(lesson.practice.options.filter((o) => o.correct).length, 1);
    assert.ok(lesson.practice.options.every((o) => o.feedback.length > 20));
  }
});

test("studio manipulation keeps meaningful accents, endings and subjects", () => {
  const studioAnswerMatches = (answer: string, accepted: string[]) =>
    gradeInteractiveAnswer(
      {
        responseType: "text",
        options: [],
        expectedAnswer: accepted[0],
        acceptedAnswers: accepted.slice(1),
      },
      undefined,
      answer,
    );
  assert.equal(studioAnswerMatches("preparais", ["préparais"]), false);
  assert.equal(studioAnswerMatches("préparait", ["préparais"]), false);
  assert.equal(studioAnswerMatches("y vais", ["J’y vais."]), false);
  assert.equal(studioAnswerMatches(" J'y vais ", ["J’y vais."]), true);
  assert.equal(studioAnswerMatches("noire", ["noires"]), false);
});

test("prepared practice adapts all six formats to the shared quiz without loosening grading", async () => {
  for (const lesson of STUDIO_LESSONS) {
    const questions = studioQuestions(lesson);
    const adapter = createStudioQuizAdapter(lesson);
    const session = await adapter.start();
    assert.equal(new Set(questions.map((q) => q.kind)).size, 6);
    for (const question of questions) {
      const answer =
        question.kind === "choice"
          ? question.options!.findIndex((o) => o.correct)
          : undefined;
      const responseText =
        question.kind === "matching"
          ? JSON.stringify(question.pairs)
          : question.answers?.[0];
      assert.equal(
        (
          await adapter.answer({
            sessionId: session.id,
            questionId: question.id,
            answer,
            responseText,
          })
        ).correct,
        true,
        `${lesson.id}:${question.id}`,
      );
    }
    if (lesson.id === "past")
      assert.equal(
        (
          await adapter.answer({
            sessionId: session.id,
            questionId: "completion",
            responseText: "preparais",
          })
        ).correct,
        false,
      );
  }
});
