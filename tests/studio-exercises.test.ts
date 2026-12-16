// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client-frenchprep-v4";
test("Studio series and attempts are immutable, resumable, paginated and isolated", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-studio-exercises-")),
    schema = path.join(dir, "schema.prisma");
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(
    schema,
    readFileSync("prisma/schema.prisma", "utf8").replace(
      "file:./dev.db",
      "file:./isolated.db",
    ),
  );
  execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "db",
      "push",
      "--schema",
      schema,
      "--skip-generate",
    ],
    { stdio: "pipe" },
  );
  const db = new PrismaClient({
    datasources: {
      db: {
        url: `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`,
      },
    },
  });
  const globals = globalThis as typeof globalThis & { prismaV4?: PrismaClient },
    previous = globals.prismaV4;
  globals.prismaV4 = db;
  try {
    const store = await import("../src/lib/grammar-lab/studio-exercises"),
      lab = await import("../src/lib/grammar-lab/store");
    const prepared = await store.initializeStudioExercises("pronouns");
    assert.ok(prepared.setId);
    assert.deepEqual(
      await store.initializeStudioExercises("pronouns"),
      prepared,
    );
    assert.equal((await store.listStudioSets("pronouns")).total, 1);
    assert.equal(
      (await lab.listLabLessons()).some((l) => l.id.startsWith("studio:")),
      false,
    );
    assert.equal(await lab.loadLabLesson("studio:pronouns"), null);
    const session = await store.startStudioAttempt(
      prepared.setId,
      undefined,
      false,
      "gap",
    );
    assert.equal(session.questions.length, 1);
    assert.equal("expectedAnswer" in session.questions[0], false);
    assert.equal(
      (await store.startStudioAttempt(prepared.setId, undefined, false, "gap"))
        .id,
      session.id,
    );
    const wrong = await store.answerStudioAttempt(
      session.id,
      "completion",
      undefined,
      "en",
    );
    assert.equal(wrong.correct, false);
    const right = await store.answerStudioAttempt(
      session.id,
      "completion",
      undefined,
      "y",
    );
    assert.equal(right.correct, true);
    assert.equal(right.firstAttemptCorrect, false);
    assert.equal(right.attemptNumber, 2);
    await store.saveStudioCursor(session.id, {
      index: 0,
      responseText: "stale draft",
      choice: null,
      finished: false,
      draft: true,
      attemptCount: 1,
    });
    assert.equal(
      (await store.studioAttemptView(session.id)).restored.responseText,
      "y",
    );
    await store.saveStudioCursor(session.id, {
      index: 0,
      responseText: "",
      choice: null,
      finished: true,
      draft: false,
      attemptCount: 2,
    });
    assert.equal(
      (await store.studioAttemptView(session.id)).restored.finished,
      true,
    );
    const resumed = await store.startStudioAttempt(prepared.setId, session.id);
    assert.equal(resumed.restored.attempts.completion.length, 2);
    assert.equal(
      (await store.listStudioAttempts(prepared.setId)).attempts[0].firstScore,
      0,
    );
    const diagnosis = await store.studioDiagnosisContext(
      session.id,
      "completion",
      wrong.attemptId,
    );
    assert.equal(diagnosis.context.responseText, "en");
    assert.equal(diagnosis.context.correct, false);
    await assert.rejects(() =>
      store.studioDiagnosisContext(session.id, "completion", "foreign"),
    );
    const original = await store.studioSet(prepared.setId);
    const data = {
      ...original.data,
      titleFrench: "Série test enregistrée",
      source: "generated" as const,
    };
    const generated = await store.saveStudioSet(
      "pronouns",
      data,
      "test-request",
    );
    assert.equal(
      (
        await store.saveStudioSet(
          "pronouns",
          { ...data, titleFrench: "Do not overwrite" },
          "test-request",
        )
      ).checksJson,
      generated.checksJson,
    );
    const separate = await store.startStudioAttempt(generated.id);
    await assert.rejects(() =>
      store.startStudioAttempt(prepared.setId, separate.id),
    );
    assert.equal(
      (await store.studioAttemptView(session.id)).questions.length,
      1,
    );
    assert.equal(
      (await store.listStudioSets("pronouns", 0, "Série test")).total,
      1,
    );
    assert.equal((await store.listStudioAttempts(generated.id)).total, 0);
    await store.answerStudioAttempt(separate.id, "recognition", 0);
    for (let i = 0; i < 10; i++) {
      const next = await store.startStudioAttempt(
        generated.id,
        undefined,
        true,
      );
      await store.answerStudioAttempt(next.id, "recognition", 0);
    }
    assert.equal(
      (await store.listStudioAttempts(generated.id, 0, "active")).total,
      11,
    );
    assert.equal(
      (await store.listStudioAttempts(generated.id, 0, "completed")).total,
      0,
    );
    assert.equal(
      (await store.listStudioAttempts(generated.id, 0)).attempts.length,
      10,
    );
    assert.equal(
      (await store.listStudioAttempts(generated.id, 1)).attempts.length,
      1,
    );
    const other = await store.initializeStudioExercises("agreement");
    assert.ok(other.setId);
    await store.deleteStudioRecord(generated.id, "set");
    assert.equal((await store.listStudioSets("pronouns")).total, 1);
    assert.equal(
      (await store.listStudioSets("agreement")).sets[0].id,
      other.setId,
    );
    assert.equal(
      await db.grammarLabSession.count({ where: { stepId: generated.id } }),
      0,
    );
    assert.equal(await db.practiceSession.count(), 0);
    assert.equal(await db.practiceAnswer.count(), 0);
    assert.equal(await db.grammarLesson.count(), 0);
    assert.equal(await db.grammarExerciseSet.count(), 0);
    const { generatedStudioFixture } =
      await import("./helpers/studio-generated-fixture");
    const custom = generatedStudioFixture("g-fixture"),
      firstRevision = await store.ensureStudioRevision(custom, {
        review: { approved: true },
      });
    assert.equal(
      (await store.resolveStudioLesson(custom.id)).title,
      custom.title,
    );
    const customSet = await store.initializeStudioExercises(custom.id);
    assert.ok(customSet.setId);
    const customAttempt = await store.startStudioAttempt(customSet.setId);
    assert.equal(
      customAttempt.questions.length,
      custom.practice.questions!.length,
    );
    const lessonOnly = structuredClone(custom);
    lessonOnly.id = "g-lesson-only";
    delete lessonOnly.practice.questions;
    await store.ensureStudioRevision(lessonOnly);
    assert.equal(
      (await store.initializeStudioExercises(lessonOnly.id)).setId,
      null,
    );
    assert.equal((await store.listStudioSets(lessonOnly.id)).total, 0);
    assert.equal(
      (await store.resolveStudioLesson(lessonOnly.id)).title,
      lessonOnly.title,
    );
    const nextRevision = await store.ensureStudioRevision({
      ...custom,
      title: "Nouvelle version vérifiée",
    });
    assert.notEqual(firstRevision, nextRevision);
    assert.equal(
      (await store.loadStudioAttempt(customAttempt.id)).row.revisionId,
      firstRevision,
    );
    assert.equal(
      (await lab.listLabLessons()).some((l) => l.id.startsWith("studio:")),
      false,
    );
  } finally {
    globals.prismaV4 = previous;
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
