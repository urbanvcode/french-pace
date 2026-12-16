// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";

test("word queue persists, serializes work, deduplicates, cancels pending jobs and supports retry and manual input", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-word-queue-"));
  const schema = path.join(dir, "schema.prisma"),
    url = `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(
    schema,
    readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url),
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
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const queue = await import("../src/lib/server/word-add-queue");
  const { setQueueConcurrency } = await import("../src/lib/ai/request-queue");
  await setQueueConcurrency(1);
  try {
    await setQueueConcurrency(2);
    await queue.enqueueWordAdd({ query: "late-first", contextSentence: "Late arrival test.", provider: "gemini" });
    const lateReleases: (() => void)[] = [];
    const lateRun = queue.runWordAddQueue(async (input) => {
      await new Promise<void>((resolve) => lateReleases.push(resolve));
      return Response.json({ word: { id: input.query, french: input.query } });
    });
    const waitForStarts = async (count: number) => {
      const deadline = Date.now() + 5000;
      while (lateReleases.length < count && Date.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 10));
      assert.equal(lateReleases.length, count);
    };
    await waitForStarts(1);
    // Let the worker reach its idle wait while the first generation is blocked.
    await new Promise((resolve) => setTimeout(resolve, 350));
    await queue.enqueueWordAdd({ query: "late-second", contextSentence: "Late arrival test.", provider: "gemini" });
    try {
      await waitForStarts(2);
    } finally {
      lateReleases.forEach((release) => release());
    }
    await lateRun;
    await db.practiceSession.deleteMany({ where: { kind: "word_add_queue", questionsJson: { contains: "late-" } } });
    await setQueueConcurrency(3);
    for (const query of ["concurrent-a", "concurrent-b", "concurrent-c", "concurrent-d"])
      await queue.enqueueWordAdd({ query, contextSentence: "Concurrency test.", provider: "gemini" });
    let active = 0, peak = 0;
    const releases: (() => void)[] = [];
    const concurrent = queue.runWordAddQueue(async (input) => {
      active++; peak = Math.max(peak, active);
      await new Promise<void>((resolve) => releases.push(resolve));
      active--;
      return Response.json({ word: { id: input.query, french: input.query } });
    });
    const deadline = Date.now() + 5000;
    while (releases.length < 3 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(releases.length, 3, "Three cards start together at a concurrency of three");
    assert.equal(peak, 3);
    releases.splice(0).forEach((release) => release());
    while (releases.length < 1 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 10));
    releases.splice(0).forEach((release) => release());
    await concurrent;
    assert.equal(peak, 3, "The worker never exceeds the configured limit");
    await db.practiceSession.deleteMany({ where: { kind: "word_add_queue", questionsJson: { contains: "concurrent-" } } });
    await setQueueConcurrency(1);
    const first = await queue.enqueueWordAdd({
      query: "juge",
      contextSentence: "Karim juge le prix.",
      provider: "gemini",
    });
    const duplicate = await queue.enqueueWordAdd({
      query: "JUGE",
      contextSentence: "Karim juge le prix.",
      provider: "gemini",
    });
    assert.equal(first.id, duplicate.id);
    const second = await queue.enqueueWordAdd({
      query: "visite",
      contextSentence: "La visite est ouverte.",
      provider: "gemini",
    });
    const third = await queue.enqueueWordAdd({
      query: "musée",
      contextSentence: "Le musée.",
      provider: "gemini",
    });
    await queue.changeWordAddJob(third.id, "cancel");
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let began!: () => void;
    const started = new Promise<void>((resolve) => {
      began = resolve;
    });
    const order: string[] = [];
    const worker = queue.runWordAddQueue(async (input) => {
      order.push(input.query);
      if (input.query === "juge") {
        began();
        await gate;
        return Response.json({ word: { id: "saved-juge", french: "juger" } });
      }
      return Response.json({ error: "Erreur de test" }, { status: 400 });
    });
    await started;
    assert.deepEqual(
      (await queue.listWordAddJobs()).map((job) => job.status),
      ["processing", "queued"],
    );
    assert.equal(queue.runWordAddQueue(), worker);
    await assert.rejects(
      queue.changeWordAddJob(first.id, "dismiss"),
      /préparation/,
    );
    release();
    await worker;
    assert.deepEqual(order, ["juge", "visite"]);
    await db.$disconnect();
    let jobs = await queue.listWordAddJobs();
    assert.equal(jobs[0].saved?.id, "saved-juge");
    assert.equal(jobs[1].status, "failed");
    await queue.changeWordAddJob(second.id, "retry");
    await queue.runWordAddQueue(async () =>
      Response.json({ word: { id: "saved-visite", french: "visite" } }),
    );
    const manual = await queue.enqueueWordAdd({
      query: "horaires",
      contextSentence: "Les horaires.",
      provider: "manual",
    });
    await queue.runWordAddQueue(async () =>
      Response.json({ prompt: "Préparez cette fiche." }),
    );
    jobs = await queue.listWordAddJobs();
    assert.equal(
      jobs.find((job) => job.id === manual.id)?.status,
      "waiting_input",
    );
    await queue.changeWordAddJob(manual.id, "respond", "réponse manuelle");
    await queue.runWordAddQueue(async (input) => {
      assert.equal(input.response, "réponse manuelle");
      return Response.json({
        word: { id: "saved-horaire", french: "horaire" },
      });
    });
    await queue.dismissFinishedWordJobs();
    assert.deepEqual(await queue.listWordAddJobs(), []);
    assert.equal(
      await db.practiceSession.count({ where: { kind: "word_add_queue" } }),
      4,
    );
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    rmSync(dir, { recursive: true, force: true });
  }
});
