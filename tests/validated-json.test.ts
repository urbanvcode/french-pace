// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { wordDetailsSchema } from "../src/lib/vocabulary";
import {
  generateValidatedJson,
  parseGeneratedJson,
  safeParseGeneratedJson,
} from "../src/lib/ai/validated-json";

test("the actual preparatifs response retains its complete card despite a repeated trailing field", () => {
  const response = readFileSync("tests/fixtures/vocabulary-preparatifs-response.txt", "utf8");
  const result = safeParseGeneratedJson(z.object({
    word: wordDetailsSchema,
    familyEntries: z.array(wordDetailsSchema),
  }), response);
  assert.equal(result.success, true, JSON.stringify(result));
  if (result.success) {
    assert.equal(result.data.word.french, "un préparatif");
    assert.ok(result.data.word.examples.length);
    assert.ok(result.data.familyEntries.length);
  }
});

test("syntax errors stay actionable instead of becoming a fabricated null schema error", () => {
  const result = safeParseGeneratedJson(z.object({ word: z.object({ french: z.string() }) }), '{"word":{"french":"préparatif"}');
  assert.equal(result.success, false);
  if (!result.success) assert.match(result.error.issues[0].message, /Incomplete generated JSON/);
  const nullResult = safeParseGeneratedJson(z.object({ word: z.string() }), "null");
  assert.equal(nullResult.success, false);
});

test("complete generated JSON accepts wrappers and braces inside quoted French", () => {
  const value = { questions: [{ text: 'Il dit "bonjour" {ici}.' }] };
  for (const text of [
    JSON.stringify(value),
    `Voici la série :\n\`\`\`json\n${JSON.stringify(value)}\n\`\`\`\nBonne pratique !`,
  ])
    assert.deepEqual(parseGeneratedJson(text), value);
});
test("truncated responses are rejected rather than salvaging nested questions", () => {
  assert.throws(
    () => parseGeneratedJson('{"questions":[{"text":"bonjour"}'),
    SyntaxError,
  );
  assert.throws(() => parseGeneratedJson(""), SyntaxError);
});

test("malformed complete responses never fall through to a valid nested dialogue plan", () => {
  const malformed =
    '{"format":"listening","dialoguePlan":{"situation":"Au musée"},"questions":[{"id":"id":"q3"}]}';
  for (const text of [
    malformed,
    `Voici le JSON :\n${malformed}\nBonne pratique !`,
  ]) {
    assert.throws(() => parseGeneratedJson(text), /Invalid generated JSON/);
  }
  assert.throws(
    () => parseGeneratedJson('{"format":"listening","plan":{"valid":true}]'),
    SyntaxError,
  );
});

test("one closer too many inside a long answer is dropped instead of failing the activity", () => {
  // The live grammar dialogue closed its question twice: "]}},{" for "]},{".
  const text =
    '{"exercise":{"questions":[{"id":"q1","gaps":[{"id":"g1","options":["avais","aurais"]}]}},{"id":"q2","question":"Réplique « } » citée"}]},"checks":[]}';
  assert.deepEqual(parseGeneratedJson(text), {
    exercise: {
      questions: [
        { id: "q1", gaps: [{ id: "g1", options: ["avais", "aurais"] }] },
        { id: "q2", question: "Réplique « } » citée" },
      ],
    },
    checks: [],
  });
});

test("malformed listening JSON triggers a syntax repair before activity validation", async () => {
  const prompts: string[] = [];
  const valid = {
    format: "listening",
    dialoguePlan: { situation: "Au musée" },
    questions: [{ id: "q3" }],
  };
  let validations = 0;
  const result = await generateValidatedJson(
    "Crée une écoute",
    async (prompt) => {
      prompts.push(prompt);
      return prompts.length === 1
        ? '{"format":"listening","dialoguePlan":{"situation":"Au musée"},"questions":[{"id":"id":"q3"}]}'
        : JSON.stringify(valid);
    },
    (value) => {
      validations++;
      return value;
    },
  );
  assert.deepEqual(result, valid);
  assert.equal(validations, 1);
  assert.match(prompts[1], /JSON invalide ou incomplet/);
  assert.doesNotMatch(prompts[1], /Invalid discriminator/);
});
test("automatic generation retries once and validates the replacement", async () => {
  const prompts: string[] = [];
  const result = await generateValidatedJson(
    "Make a quiz",
    async (prompt) => {
      prompts.push(prompt);
      return prompts.length === 1 ? '{"questions":' : '{"questions":[1,2]}';
    },
    (value) => {
      const quiz = value as { questions: number[] };
      assert.equal(quiz.questions.length, 2);
      return quiz;
    },
  );
  assert.deepEqual(result.questions, [1, 2]);
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /JSON complet/);
});
test("three invalid generations produce a provider error, not a paste instruction", async () => {
  let calls = 0;
  await assert.rejects(
    generateValidatedJson(
      "Make a quiz",
      async () => {
        calls++;
        return "broken";
      },
      (value) => value,
    ),
    /après trois essais/,
  );
  assert.equal(calls, 3);
});

test("repair retries include the failed payload and precise validation errors", async () => {
  const prompts: string[] = [];
  const result = await generateValidatedJson(
    "Make a quiz",
    async (prompt) => {
      prompts.push(prompt);
      return JSON.stringify({
        options:
          prompts.length < 3 ? ["un", "un"] : ["un", "deux", "trois", "quatre"],
      });
    },
    (value) => {
      const q = value as { options: string[] };
      if (new Set(q.options).size !== 4)
        throw new Error("questions.0.options: four distinct choices required");
      return q;
    },
  );
  assert.equal(result.options.length, 4);
  assert.equal(prompts.length, 3);
  assert.match(prompts[1], /questions\.0\.options/);
  assert.ok(
    prompts[1].includes(
      JSON.stringify(JSON.stringify({ options: ["un", "un"] })),
    ),
  );
  assert.match(prompts[1], /conserve les questions valides/);
  assert.match(prompts[1], /responseType=text.*expectedAnswer/);
  assert.match(prompts[1], /listening_gaps.*audioText/s);
});
