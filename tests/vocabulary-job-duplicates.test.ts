// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { advanceCardJob, createCardJob } from "../src/lib/vocabulary-jobs";
import { card } from "./fixtures/vocabulary-card";

const isolated = !!process.env.FRENCHPREP_TEST_DATABASE_URL;

test("a paused series resumes with one headword per family card", { skip: !isolated }, async () => {
  const job = await createCardJob("series", "gemini", [card("horaire"), {
    ...card("recruter", "verbe"),
    wordFamilyRelations: [
      { form: "recruteur / recruteuse", partOfSpeech: "nom", relationType: "related", note: "" },
      { form: "qualitatif, qualitative", partOfSpeech: "adjectif", relationType: "related", note: "" },
    ],
  }]);
  try {
    const first = await advanceCardJob(job.id, "gemini", undefined, async () => {
      throw new Error("The first card is already complete");
    });
    assert.equal(first.completed, 1);

    const resumed = await advanceCardJob(job.id, "gemini", undefined, async (_provider, prompt) => {
      assert.ok(prompt.includes('"form":"recruteur"'));
      assert.ok(prompt.includes('"form":"qualitatif"'));
      assert.ok(!prompt.includes("recruteur / recruteuse"));
      assert.ok(!prompt.includes("qualitatif, qualitative"));
      return JSON.stringify({ words: [card("un recruteur"), card("qualitatif", "adjectif")] });
    });
    assert.equal(resumed.ready, true);
    assert.equal(resumed.completed, 2);
    assert.deepEqual(resumed.words?.[0], first.words?.[0]);
    assert.deepEqual(resumed.words?.[1]?.familyPreviews.map((preview) => preview.french), ["recruteur", "qualitatif"]);
    assert.match(resumed.words?.[1]?.wordFamilyRelations[0].note ?? "", /recruteuse/);
  } finally {
    await db.practiceSession.delete({ where: { id: job.id } });
  }
});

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
      assert.equal(calls, 5);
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

test("replacement alternatives recover after three repeated batches without overfilling", { skip: !isolated }, async () => {
  const job = await createCardJob("series", "gemini", [card("zz-test-alpha")], {
    count: 2,
    theme: "recovery test",
    focus: "nouns",
  });
  let calls = 0;
  try {
    const result = await advanceCardJob(job.id, "gemini", undefined, async (_provider, prompt) => {
      calls++;
      if (calls > 1) {
        assert.match(prompt, /exactement 4 mots/);
        assert.match(prompt, /catégorie grammaticale demandée/);
        assert.match(prompt, /exclusivement des noms/);
      }
      return JSON.stringify({ words: calls < 4
        ? [card("zz-test-alpha")]
        : [card("zz-test-alpha"), card("zz-test-beta"), card("zz-test-gamma"), card("zz-test-delta")] });
    });
    assert.equal(calls, 4);
    assert.equal(result.preparedWords, 2);
    assert.deepEqual(result.words?.map(word => word!.french), ["zz-test-alpha", "zz-test-beta"]);
  } finally {
    await db.practiceSession.delete({ where: { id: job.id } });
  }
});

test.after(async () => {
  if (isolated) await db.$disconnect();
});
