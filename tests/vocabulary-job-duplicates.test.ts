import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { advanceCardJob, createCardJob } from "../src/lib/vocabulary-jobs";
import { card } from "./fixtures/vocabulary-card";

const isolated = !!process.env.FRENCHPREP_TEST_DATABASE_URL;

test(
  "duplicate roots are replaced without discarding the valid words",
  { skip: !isolated },
  async () => {
    const job = await createCardJob("series", "gemini", [], {
      count: 3,
      theme: "duplicate test",
    });
    let calls = 0;
    try {
      const result = await advanceCardJob(
        job.id,
        "gemini",
        undefined,
        async () => {
          calls++;
          return JSON.stringify({
            words:
              calls === 1
                ? [
                    card("zz-test-alpha"),
                    card("zz-test-alpha"),
                    card("zz-test-beta"),
                  ]
                : [card("zz-test-gamma")],
          });
        },
      );
      assert.equal(calls, 2);
      assert.equal(result.preparedWords, 3);
      assert.deepEqual(
        result.words?.map((word) => word!.french),
        ["zz-test-alpha", "zz-test-beta", "zz-test-gamma"],
      );
    } finally {
      await db.practiceSession.delete({ where: { id: job.id } });
    }
  },
);

test(
  "manual duplicates keep the valid roots and return a replacement prompt",
  { skip: !isolated },
  async () => {
    const job = await createCardJob("series", "manual", [], {
      count: 3,
      theme: "manual duplicate test",
    });
    try {
      const result = await advanceCardJob(
        job.id,
        "manual",
        JSON.stringify({
          words: [
            card("zz-test-alpha"),
            card("zz-test-alpha"),
            card("zz-test-beta"),
          ],
        }),
        async () => {
          throw new Error("Manual mode must not call a provider");
        },
      );
      assert.equal(result.preparedWords, 2);
      assert.ok(result.prompt);
      const resumed = await advanceCardJob(
        job.id,
        "manual",
        JSON.stringify({ words: [card("zz-test-gamma")] }),
      );
      assert.equal(resumed.preparedWords, 3);
    } finally {
      await db.practiceSession.delete({ where: { id: job.id } });
    }
  },
);

test(
  "repeated replacement failure preserves its checkpoint and can resume",
  { skip: !isolated },
  async () => {
    const job = await createCardJob(
      "series",
      "gemini",
      [card("zz-test-alpha")],
      { count: 3, theme: "resume duplicate test" },
    );
    let calls = 0;
    try {
      await assert.rejects(
        advanceCardJob(job.id, "gemini", undefined, async () => {
          calls++;
          return JSON.stringify({
            words:
              calls === 1
                ? [card("zz-test-alpha"), card("zz-test-beta")]
                : [card("zz-test-alpha")],
          });
        }),
        /conservées/,
      );
      assert.equal(calls, 3);
      const saved = await db.practiceSession.findUniqueOrThrow({
        where: { id: job.id },
      });
      assert.equal(JSON.parse(saved.questionsJson).length, 2);
      const resumed = await advanceCardJob(
        job.id,
        "gemini",
        undefined,
        async () => JSON.stringify({ words: [card("zz-test-gamma")] }),
      );
      assert.equal(resumed.preparedWords, 3);
    } finally {
      await db.practiceSession.delete({ where: { id: job.id } });
    }
  },
);

test.after(async () => {
  if (isolated) await db.$disconnect();
});
