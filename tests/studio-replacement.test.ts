// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { finalizeStudioReplacement } from "../src/lib/grammar-lab/studio-replacement";

test("regeneration removes its source only after its own replacement is saved and approved", async () => {
  const source = await db.grammarLesson.create({
    data: {
      titleFrench: "Replacement fixture",
      concept: "test",
      level: "A2",
      summaryFrench: "Fixture",
      lessonJson: "{}",
    },
  });
  const id = "g-" + crypto.randomUUID(),
    rootId = "studio:" + id;
  const replacementSource = { id: source.id, format: "original" as const };
  try {
    await assert.rejects(
      () => finalizeStudioReplacement(id, replacementSource),
      /enregistrée/,
    );
    assert.ok(await db.grammarLesson.findUnique({ where: { id: source.id } }));
    await db.grammarLabLesson.create({
      data: { id: rootId, title: "New fixture", topic: "test", level: "A2" },
    });
    const revision = await db.grammarLabRevision.create({
      data: {
        lessonId: rootId,
        number: 1,
        contentJson: "{}",
        metadataJson: JSON.stringify({
          review: { approved: false },
          replacementSource,
        }),
      },
    });
    await db.grammarLabLesson.update({
      where: { id: rootId },
      data: { activeRevisionId: revision.id },
    });
    await assert.rejects(
      () => finalizeStudioReplacement(id, replacementSource),
      /validée/,
    );
    assert.ok(await db.grammarLesson.findUnique({ where: { id: source.id } }));
    await db.grammarLabRevision.update({
      where: { id: revision.id },
      data: {
        metadataJson: JSON.stringify({
          review: { approved: true },
          replacementSource,
        }),
      },
    });
    await assert.rejects(
      () =>
        finalizeStudioReplacement(id, {
          id: "different-source",
          format: "original",
        }),
      /validée/,
    );
    await finalizeStudioReplacement(id, replacementSource);
    assert.equal(
      await db.grammarLesson.findUnique({ where: { id: source.id } }),
      null,
    );
    assert.ok(await db.grammarLabLesson.findUnique({ where: { id: rootId } }));
    await assert.doesNotReject(() =>
      finalizeStudioReplacement(id, replacementSource),
    );
  } finally {
    await db.grammarLesson.deleteMany({ where: { id: source.id } });
    await db.grammarLabLesson.deleteMany({ where: { id: rootId } });
  }
});
