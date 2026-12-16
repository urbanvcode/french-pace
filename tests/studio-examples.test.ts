// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { STUDIO_LESSONS } from "../src/lib/grammar-lab/studio-fixtures";
import {
  initialStudioExamples,
  validateStudioExamples,
} from "../src/lib/grammar-lab/studio-examples";
import { generateStudioExamples } from "../src/lib/grammar-lab/studio-example-generation";
test("three prepared worked examples cover concepts and exact repeated-word breakdowns", () => {
  for (const lesson of STUDIO_LESSONS) {
    const examples = initialStudioExamples(lesson);
    assert.equal(validateStudioExamples(examples, lesson).length, 3);
    assert.ok(examples.every((e) => e.breakdown.length >= 2));
  }
  const lesson = STUDIO_LESSONS[1],
    bad = structuredClone(initialStudioExamples(lesson));
  bad[0].breakdown[0].text = "absent";
  assert.throws(() => validateStudioExamples(bad, lesson), /exactement/);
  const repeated = structuredClone(initialStudioExamples(lesson));
  repeated[1].breakdown[2].occurrence = 2;
  assert.throws(() => validateStudioExamples(repeated, lesson), /occurrence/);
});
test("refresh validates and reviews all three before replacing the old set", async () => {
  const lesson = STUDIO_LESSONS[1],
    old = initialStudioExamples(lesson),
    snapshot = JSON.stringify(old),
    fresh = structuredClone(old);
  fresh.forEach((e) => {
    e.sentence.text = `Voilà : ${e.sentence.text}`;
  });
  let calls = 0;
  const responses = [
    JSON.stringify({ examples: old }),
    JSON.stringify({ examples: fresh }),
    JSON.stringify({ approved: true, issues: [] }),
  ];
  const result = await generateStudioExamples(lesson, old, async () => {
    calls++;
    return responses.shift()!;
  });
  assert.equal(result.length, 3);
  assert.equal(calls, 3);
  assert.equal(JSON.stringify(old), snapshot);
  let failed = 0;
  await assert.rejects(() =>
    generateStudioExamples(lesson, old, async () => {
      failed++;
      return JSON.stringify({ examples: [] });
    }),
  );
  assert.equal(failed, 2);
  assert.equal(JSON.stringify(old), snapshot);
});

test("concept coverage includes exact breakdown spans without forcing overlapping highlights", () => {
  const lesson = structuredClone(STUDIO_LESSONS[1]);
  const examples = initialStudioExamples(lesson);
  lesson.concepts.unshift({
    id: "component",
    label: "Élément de construction",
    description: "Le composant expliqué dans le découpage.",
    family: "pronoun",
  });
  assert.throws(
    () => validateStudioExamples(examples, lesson),
    /component.*breakdown/,
  );
  examples[0].breakdown[0].conceptId = "component";
  assert.doesNotThrow(() => validateStudioExamples(examples, lesson));
  examples[0].breakdown[0].text = "forme absente";
  assert.throws(() => validateStudioExamples(examples, lesson), /exactement/);
});

test("each example can teach through its exact labelled breakdown without a coloured sentence span", () => {
  const lesson = STUDIO_LESSONS[1];
  const examples = structuredClone(initialStudioExamples(lesson));
  for (const example of examples) example.sentence.annotations = [];
  assert.doesNotThrow(() => validateStudioExamples(examples, lesson));
  for (const part of examples[2].breakdown) delete part.conceptId;
  assert.throws(
    () => validateStudioExamples(examples, lesson),
    /Chaque exemple doit identifier/,
  );
});

