// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { demoLesson } from "../src/lib/grammar-lab/fixtures";

test("isolated storage keeps revisions immutable, rejects stale activation and binds sessions", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "frenchprep-lab-store-"));
  process.env.FRENCHPREP_TEST_DATABASE_URL = `file:${path.join(dir, "test.db").replaceAll("\\", "/")}`;
  const { db } = await import("../src/lib/db");
  try {
    const sql = await readFile(
      path.join(
        process.cwd(),
        "prisma/migrations/20261216000000_baseline/migration.sql",
      ),
      "utf8",
    );
    for (const statement of sql
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean))
      await db.$executeRawUnsafe(statement);
    const { saveLabRevision, loadLabLesson, startLabSession } =
      await import("../src/lib/grammar-lab/store");
    const lesson = structuredClone(demoLesson("demo-y-en")!.lesson);
    const first = await saveLabRevision(lesson, {
      provider: "test",
      review: { approved: true, issues: [] },
    });
    const before = await db.grammarLabRevision.findUniqueOrThrow({
      where: { id: first.revisionId },
    });
    const session = await startLabSession(
      (await loadLabLesson(first.id))!,
      "guided",
    );
    const modified = structuredClone(lesson);
    modified.plan.summary = "Une nouvelle version de la même leçon.";
    const second = await saveLabRevision(
      modified,
      { provider: "test" },
      first.id,
      first.revisionId,
    );
    assert.equal(second.number, 2);
    assert.equal(
      (await loadLabLesson(first.id))!.revisionId,
      second.revisionId,
    );
    assert.equal(
      (await loadLabLesson(first.id, first.revisionId))!.lesson.plan.summary,
      lesson.plan.summary,
    );
    assert.equal(
      (
        await db.grammarLabRevision.findUniqueOrThrow({
          where: { id: first.revisionId },
        })
      ).contentJson,
      before.contentJson,
    );
    assert.equal(
      (
        await db.grammarLabSession.findUniqueOrThrow({
          where: { id: session.id },
        })
      ).revisionId,
      first.revisionId,
    );
    await assert.rejects(
      saveLabRevision(lesson, {}, first.id, first.revisionId),
      /autre version/,
    );
    assert.equal(
      await db.grammarLabRevision.count({ where: { lessonId: first.id } }),
      2,
    );
    const invalid = structuredClone(lesson);
    invalid.steps[0].blocks[0].conceptIds = ["invalid"];
    await assert.rejects(
      saveLabRevision(invalid, {}, first.id, second.revisionId),
    );
    assert.equal(
      (await loadLabLesson(first.id))!.revisionId,
      second.revisionId,
    );
    await db.grammarLabLesson.delete({ where: { id: first.id } });
    assert.equal(await db.grammarLabSession.count(), 0);
    assert.equal(await db.grammarLabRevision.count(), 0);
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    await rm(dir, { recursive: true, force: true });
  }
});
