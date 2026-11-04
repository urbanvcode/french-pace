import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  AcceptableDraftRejection,
  InvalidGenerationError,
  generateValidatedJson,
  parseGeneratedJson,
} from "../src/lib/ai/validated-json";
import { validateQuizQuality } from "../src/lib/quiz-quality";
import { generateActivityJson } from "../src/lib/schedule/activity-generation";
import {
  validateActivityExercise,
  validateNewReadingQuiz,
} from "../src/lib/schedule/activity-content";
import {
  analysisSchema,
  normalizeAnalysisInput,
  parseJson,
} from "../src/lib/schemas";
import { listeningActivity } from "./fixtures/listening-activity";
import {
  analysisDefects,
  brokenResponses,
  completeResponse,
  criticalDefects,
  duplicateOptionsQuestion,
  harmlessAnalysisVariation,
  linkAnalysis,
  readingExercise,
  recoverableResponses,
} from "./generation/fixtures";

/** Tests marked `todo` describe the required behaviour and fail today. node:test
 * reports them without failing the run. Drop the `todo` when the named chunk
 * makes them pass. */
const expectedFailure = (chunk: string) => ({ todo: `fixed by Chunk ${chunk}` });

const titleSchema = z.object({ title: z.string() });
const validateTitle = (value: unknown) => titleSchema.parse(value);
const analysisResult = (value: unknown) =>
  analysisSchema.safeParse(normalizeAnalysisInput(value));

// Already handled by the activity pipeline.

for (const [name, response] of Object.entries(recoverableResponses))
  test(`activity parser recovers a ${name} response`, () => {
    assert.ok(parseGeneratedJson(response));
  });

for (const [name, response] of Object.entries(brokenResponses))
  test(`activity parser never invents content from a ${name} response`, () => {
    assert.throws(() => parseGeneratedJson(response), SyntaxError);
  });

for (const [name, response] of Object.entries(brokenResponses))
  test(`a ${name} response is replaced by a later valid one`, async () => {
    const replies = [response, completeResponse];
    const result = await generateValidatedJson(
      "prompt",
      async () => replies.shift()!,
      validateTitle,
    );
    assert.equal(result.title, "Une séance complète");
  });

test("a draft that always fails a correctness check is never shipped", async () => {
  await assert.rejects(
    generateValidatedJson(
      "prompt",
      async () => completeResponse,
      () => {
        throw new Error("answerSupport : la clé de réponse est fausse");
      },
    ),
    InvalidGenerationError,
  );
});

test("a draft with only a quality remark ships when rounds run out", async () => {
  const result = await generateValidatedJson(
    "prompt",
    async () => completeResponse,
    (value): { title: string } => {
      throw new AcceptableDraftRejection("editorialQuality : à polir", validateTitle(value));
    },
    undefined,
    { maxAttempts: 2 },
  );
  assert.equal(result.title, "Une séance complète");
});

test("the reading fixture is a valid exercise", () => {
  assert.ok(validateNewReadingQuiz(validateActivityExercise(readingExercise()), 1));
});

for (const [name, build] of Object.entries(criticalDefects))
  test(`a reading exercise with ${name} is rejected`, () => {
    assert.throws(() => validateActivityExercise(build()));
  });

test("options that only differ by case and punctuation are rejected", async () => {
  await assert.rejects(
    validateQuizQuality([duplicateOptionsQuestion]),
    /options équivalentes/u,
  );
});

test("the link analysis fixture is valid", () => {
  assert.equal(analysisResult(linkAnalysis()).success, true);
});

test("link analysis fills harmless variations in skills and distractor notes", () => {
  assert.equal(analysisResult(harmlessAnalysisVariation()).success, true);
});

// Expected failures: the causes of the errors learners see.

for (const name of ["proseWrapped", "fencedWithProse", "strayClosers"] as const)
  test(
    `link lesson parser recovers a ${name} response, as the activity parser does`,
    expectedFailure("2.4"),
    () => {
      assert.ok(parseJson(recoverableResponses[name]));
    },
  );

test(
  "a truncated response is reported as cut off, not as invalid JSON",
  expectedFailure("2.2"),
  async () => {
    const prompts: string[] = [];
    await generateValidatedJson(
      "prompt",
      async (prompt) => {
        prompts.push(prompt);
        return prompts.length === 1 ? brokenResponses.truncated : completeResponse;
      },
      validateTitle,
    );
    assert.match(prompts[1], /tronqu|coupée/iu);
  },
);

test(
  "an empty reply is retried as a connection problem and uses no repair round",
  expectedFailure("2.2"),
  async () => {
    const replies: string[] = [brokenResponses.empty, completeResponse];
    const result = await generateValidatedJson(
      "prompt",
      async () => replies.shift()!,
      validateTitle,
      undefined,
      { maxAttempts: 1 },
    );
    assert.equal(result.title, "Une séance complète");
  },
);

test(
  "a failed activity can be retried with a fresh draft instead of replaying the rejected one",
  expectedFailure("2.4"),
  async () => {
    // request-queue.ts:220 discards rejected checkpoints only for this wording.
    const retryDiscardsDraft = /après (?:trois|\d+) essais/u;
    await assert.rejects(
      generateActivityJson(
        "prompt",
        listeningActivity,
        async () => completeResponse,
        () => {
          throw new Error("answerSupport : la clé de réponse est fausse");
        },
      ),
      (error: Error) => retryDiscardsDraft.test(error.message),
    );
  },
);

test(
  "one link analysis row outside an enum doesn't discard the questions",
  expectedFailure("7.4"),
  () => {
    const parsed = analysisResult(analysisDefects.badConnectorCategory());
    assert.equal(parsed.success, true);
    assert.equal(parsed.data?.quizQuestions.length, 3);
    assert.equal(parsed.data?.connectors.length, 1);
  },
);

test(
  "a link lesson keeps its usable questions when too few were written",
  expectedFailure("7.3"),
  () => {
    const parsed = analysisResult(analysisDefects.tooFewQuestions());
    assert.equal(parsed.success, true);
    assert.equal(parsed.data?.quizQuestions.length, 2);
  },
);

test(
  "long captions are merged instead of failing the lesson",
  expectedFailure("7.1"),
  () => {
    assert.equal(analysisResult(analysisDefects.tooManySentences()).success, true);
  },
);
