// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { changeQueueSettings, queueSettings, setQueueChoices, setQueueConcurrency } from "../src/lib/ai/request-settings";
import { listAIQueueJobs } from "../src/lib/ai/request-queue";
import { readQueueDatabase } from "../src/lib/ai/usage-report-io";
import { endedAgo, justFinished, newestFirst, RECENT_MS } from "../src/lib/job-list";
import { QUEUE_CHOICES, cleanupAfterMs, queueBarShows, readQueueChoices } from "../src/lib/job-queue-settings";
import { cleanUpFinishedJobs, cleanUpFinishedJobsNowAndThen, hideFinishedJobs } from "../src/lib/server/job-cleanup";
import { enqueueWordAdd, listWordAddJobs } from "../src/lib/server/word-add-queue";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms);

async function requestJob(status: string, age: number, extra: { owner?: string; recipe?: string } = {}) {
  const id = `job-${randomUUID()}`;
  await db.generationJob.create({
    data: {
      id,
      owner: extra.owner ?? "ai-request",
      recipe: extra.recipe ?? "ai-request",
      provider: "test",
      status,
      deadlineAt: new Date(Date.now() + DAY),
      updatedAt: ago(age),
      telemetryJson: JSON.stringify({
        label: `${status} ${id}`,
        response: JSON.stringify({ result: "kept" }),
        input: { path: "/api/x", method: "POST", body: "{}", contentType: "application/json", ...(extra.owner ? { owner: extra.owner } : {}) },
      }),
      parts: { create: { key: "request", inputHash: "", status: status === "completed" ? "completed" : "pending" } },
    },
  });
  return id;
}
const statusOf = async (id: string) => (await db.generationJob.findUniqueOrThrow({ where: { id } })).status;
const telemetryOf = async (id: string) => JSON.parse((await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson);

afterEach(async () => {
  await db.generationJob.deleteMany();
  await db.practiceSession.deleteMany({ where: { kind: { in: ["ai_request_queue", "word_add_queue", "ai_queue_settings"] } } });
  (globalThis as { frenchprepJobCleanupAt?: number }).frenchprepJobCleanupAt = undefined;
});

// ---- The choices -------------------------------------------------------------------------

test("nothing saved reads as the defaults, and a saved oddity falls back to its default alone", () => {
  assert.deepEqual(readQueueChoices(undefined), QUEUE_CHOICES);
  assert.deepEqual(readQueueChoices({ show: "sometimes", cleanup: 3, notice: "yes", tabTitle: false, autoClose: true }), {
    ...QUEUE_CHOICES,
    tabTitle: false,
    autoClose: true,
  });
  assert.equal(readQueueChoices({ show: "hidden" }).show, "hidden");
  assert.equal(readQueueChoices({ cleanup: "never" }).cleanup, "never");
});

test("each time reads as its length, and never as no limit", () => {
  assert.equal(cleanupAfterMs("1h"), HOUR);
  assert.equal(cleanupAfterMs("1d"), DAY);
  assert.equal(cleanupAfterMs("7d"), 7 * DAY);
  assert.equal(cleanupAfterMs("never"), null);
});

test("always shows the bar, during a job only with something listed, hidden only for what waits on the learner", () => {
  const off = { autoClose: false };
  assert.equal(queueBarShows({ show: "always", ...off }, []), true);
  assert.equal(queueBarShows({ show: "always", autoClose: true }, ["completed"]), true);
  assert.equal(queueBarShows({ show: "job", ...off }, []), false);
  assert.equal(queueBarShows({ show: "job", ...off }, ["queued"]), true);
  assert.equal(queueBarShows({ show: "job", ...off }, ["completed"]), true);
  assert.equal(queueBarShows({ show: "job", autoClose: true }, ["completed"]), false, "closes by itself");
  assert.equal(queueBarShows({ show: "job", autoClose: true }, ["completed", "failed"]), true);
  assert.equal(queueBarShows({ show: "hidden", ...off }, ["processing", "completed"]), false);
  assert.equal(queueBarShows({ show: "hidden", ...off }, ["failed"]), true);
  assert.equal(queueBarShows({ show: "hidden", ...off }, ["stopped"]), true);
});

test("choices survive, and don't disturb the pause or the job limit saved in the same row", async () => {
  await setQueueConcurrency(2);
  await changeQueueSettings({ paused: true });
  await setQueueChoices({ show: "hidden", cleanup: "1h", notice: false, tabTitle: false, autoClose: true });
  const saved = await queueSettings();
  assert.deepEqual(
    [saved.show, saved.cleanup, saved.notice, saved.tabTitle, saved.autoClose, saved.paused, saved.maxConcurrent],
    ["hidden", "1h", false, false, true, true, 2],
  );
  await setQueueChoices({ notice: true });
  const after = await queueSettings();
  assert.deepEqual([after.notice, after.tabTitle, after.show], [true, false, "hidden"], "one change leaves the others");
});

// ---- When, in words ----------------------------------------------------------------------

test("how long ago reads in plain words, and what's unknown says nothing", () => {
  const now = 10 * DAY;
  const at = (ms: number) => ({ endedAt: now - ms });
  assert.equal(endedAgo(at(5_000), now), "à l’instant");
  assert.equal(endedAgo(at(4 * 60_000), now), "il y a 4\u00a0min");
  assert.equal(endedAgo(at(2 * HOUR), now), "il y a 2\u00a0h");
  assert.equal(endedAgo(at(DAY + HOUR), now), "hier");
  assert.equal(endedAgo(at(3 * DAY), now), "il y a 3\u00a0jours");
  assert.equal(endedAgo({}, now), undefined);
  assert.equal(endedAgo({ createdAt: new Date(now - 2 * HOUR).toISOString() }, now), "il y a 2\u00a0h");
});

test("a job just ended stays with what's running; later it's only in the history, newest first", () => {
  const now = 10 * DAY;
  assert.equal(justFinished({ endedAt: now - 1 }, now), true);
  assert.equal(justFinished({ endedAt: now - RECENT_MS }, now), false);
  assert.equal(justFinished({}, now), true, "a time it doesn't know doesn't lose it");
  const rows = [{ endedAt: 1 }, { endedAt: 3 }, { endedAt: 2 }].sort(newestFirst);
  assert.deepEqual(rows.map((row) => row.endedAt), [3, 2, 1]);
});

// ---- Cleanup never touches a result or a running job -------------------------------------

test("cleanup hides a finished job, as « Retirer » does, and keeps what it was and its reply", async () => {
  await setQueueChoices({ cleanup: "1h" });
  const old = await requestJob("completed", 2 * HOUR);
  const fresh = await requestJob("completed", HOUR / 2);
  await cleanUpFinishedJobs();
  assert.equal(await statusOf(old), "deleted");
  const telemetry = await telemetryOf(old);
  assert.equal(telemetry.clearedFrom, "completed");
  assert.ok(telemetry.clearedAt);
  assert.equal(telemetry.response, JSON.stringify({ result: "kept" }));
  assert.equal(await statusOf(fresh), "completed");
  assert.deepEqual((await listAIQueueJobs()).map((job) => job.id), [fresh]);
  assert.equal(await db.generationPart.count({ where: { jobId: old, status: "completed" } }), 1, "its part stays");
});

test("the usage report still counts a job cleanup hid", async () => {
  await setQueueChoices({ cleanup: "1h" });
  const before = await readQueueDatabase(process.env.FRENCHPREP_TEST_DATABASE_URL!.replace(/^file:/u, ""));
  const old = await requestJob("completed", 2 * HOUR);
  const counted = await readQueueDatabase(process.env.FRENCHPREP_TEST_DATABASE_URL!.replace(/^file:/u, ""));
  await cleanUpFinishedJobs();
  const after = await readQueueDatabase(process.env.FRENCHPREP_TEST_DATABASE_URL!.replace(/^file:/u, ""));
  assert.equal(counted.rows.length, before.rows.length + 1);
  assert.equal(after.rows.length, counted.rows.length, "still there once hidden");
  assert.equal(await statusOf(old), "deleted");
});

test("however old, anything running, waiting, failed or stopped stays", async () => {
  await setQueueChoices({ cleanup: "1h" });
  const ids = await Promise.all(["queued", "processing", "pausing", "paused", "failed", "stopped"].map((status) => requestJob(status, 30 * DAY)));
  await cleanUpFinishedJobs();
  assert.deepEqual(await Promise.all(ids.map(statusOf)), ["queued", "processing", "pausing", "paused", "failed", "stopped"]);
});

test("a job with an owner is left to it: a word's request and the tutor's turn", async () => {
  await setQueueChoices({ cleanup: "1h" });
  const word = await requestJob("completed", 30 * DAY, { owner: "word-add-x" });
  const tutor = await requestJob("completed", 30 * DAY, { owner: "tutor-turn" });
  await cleanUpFinishedJobs();
  assert.deepEqual([await statusOf(word), await statusOf(tutor)], ["completed", "completed"]);
});

test("never means never; each time takes only what's older than it", async () => {
  await setQueueChoices({ cleanup: "never" });
  const year = await requestJob("completed", 365 * DAY);
  await cleanUpFinishedJobs();
  assert.equal(await statusOf(year), "completed");
  await setQueueChoices({ cleanup: "7d" });
  const week = await requestJob("completed", 6 * DAY);
  await cleanUpFinishedJobs();
  assert.equal(await statusOf(year), "deleted");
  assert.equal(await statusOf(week), "completed");
  await setQueueChoices({ cleanup: "1d" });
  await cleanUpFinishedJobs();
  assert.equal(await statusOf(week), "deleted");
});

test("with nothing chosen, a finished job stays seven days", async () => {
  const six = await requestJob("completed", 6 * DAY);
  const eight = await requestJob("completed", 8 * DAY);
  await cleanUpFinishedJobs();
  assert.deepEqual([await statusOf(six), await statusOf(eight)], ["completed", "deleted"]);
});

test("a finished word goes from the list, keeps its card, and comes back if added again", async () => {
  await setQueueChoices({ cleanup: "1h" });
  const row = await enqueueWordAdd({ query: "bouleverser", contextSentence: "", provider: "manual" });
  const saved = { id: "card-1", french: "bouleverser" };
  await db.practiceSession.update({
    where: { id: row.id },
    data: { status: "completed", completedAt: ago(2 * HOUR), metaJson: JSON.stringify({ saved }) },
  });
  await cleanUpFinishedJobs();
  assert.equal((await db.practiceSession.findUniqueOrThrow({ where: { id: row.id } })).status, "dismissed");
  assert.deepEqual(JSON.parse((await db.practiceSession.findUniqueOrThrow({ where: { id: row.id } })).metaJson!).saved, saved);
  assert.equal((await listWordAddJobs()).length, 0);
  const again = await enqueueWordAdd({ query: "bouleverser", contextSentence: "", provider: "manual" });
  assert.equal(again.status, "completed");
  assert.deepEqual(again.saved, saved);
});

test("a failed or waiting word stays, however old", async () => {
  await setQueueChoices({ cleanup: "1h" });
  const make = (status: string, query: string) =>
    db.practiceSession.create({
      data: { id: `word-add-${randomUUID()}`, kind: "word_add_queue", status, createdAt: ago(30 * DAY), questionsJson: JSON.stringify({ query, contextSentence: "", provider: "x" }), metaJson: "{}" },
    });
  await make("failed", "a");
  await make("waiting_input", "b");
  await cleanUpFinishedJobs();
  assert.deepEqual((await listWordAddJobs()).map((word) => word.status).sort(), ["failed", "waiting_input"]);
});

test("an engine word only gets its hidden mark: its status and parts stay", async () => {
  await setQueueChoices({ cleanup: "1h" });
  const id = `job-${randomUUID()}`;
  await db.generationJob.create({
    data: {
      id,
      owner: "word-add",
      recipe: "word-add",
      provider: "test",
      status: "completed",
      deadlineAt: new Date(Date.now() + DAY),
      updatedAt: ago(2 * HOUR),
      telemetryJson: JSON.stringify({ input: { query: "réussir" } }),
      parts: { create: { key: "core", inputHash: "", status: "completed", outputJson: '{"ok":true}' } },
    },
  });
  await cleanUpFinishedJobs();
  const row = await db.generationJob.findUniqueOrThrow({ where: { id }, include: { parts: true } });
  assert.equal(row.status, "completed");
  assert.equal(JSON.parse(row.telemetryJson).dismissed, true);
  assert.equal(row.parts[0].outputJson, '{"ok":true}');
  assert.equal((await listWordAddJobs()).length, 0);
});

test("an engine word still running isn't marked, and a failed one stays", async () => {
  await setQueueChoices({ cleanup: "1h" });
  for (const status of ["processing", "failed"])
    await db.generationJob.create({
      data: {
        id: `job-${randomUUID()}`,
        owner: "word-add",
        recipe: "word-add",
        provider: "test",
        status,
        deadlineAt: new Date(Date.now() + DAY),
        updatedAt: ago(30 * DAY),
        telemetryJson: JSON.stringify({ input: { query: status } }),
      },
    });
  await cleanUpFinishedJobs();
  assert.deepEqual((await listWordAddJobs()).map((word) => word.status).sort(), ["failed", "processing"]);
});

test("an old row that finished goes as « Effacer » does; one that failed stays", async () => {
  await setQueueChoices({ cleanup: "1h" });
  const make = (status: string) =>
    db.practiceSession.create({
      data: {
        kind: "ai_request_queue",
        status,
        createdAt: ago(30 * DAY),
        questionsJson: JSON.stringify({ path: "/api/x", method: "POST", body: "{}", contentType: "application/json" }),
        metaJson: JSON.stringify({ label: `Ancienne ${status}` }),
      },
    });
  const done = await make("completed");
  const failed = await make("failed");
  await cleanUpFinishedJobs();
  const row = await db.practiceSession.findUniqueOrThrow({ where: { id: done.id } });
  assert.equal(row.status, "deleted");
  assert.equal(JSON.parse(row.metaJson!).clearedFrom, "completed");
  assert.equal((await db.practiceSession.findUniqueOrThrow({ where: { id: failed.id } })).status, "failed");
});

test("emptying the history takes everything finished, whatever the setting, and nothing else", async () => {
  await setQueueChoices({ cleanup: "never" });
  const done = await requestJob("completed", 1_000);
  const failed = await requestJob("failed", 1_000);
  const running = await requestJob("processing", 1_000);
  await hideFinishedJobs(new Date());
  assert.deepEqual([await statusOf(done), await statusOf(failed), await statusOf(running)], ["deleted", "failed", "processing"]);
});

test("dismissing rows of the history hides only those, and only if finished: nothing running stops", async () => {
  const shown = await requestJob("completed", 1_000);
  const other = await requestJob("completed", 1_000);
  const running = await requestJob("processing", 1_000);
  const failed = await requestJob("failed", 1_000);
  await hideFinishedJobs(new Date(), [shown, running, failed]);
  assert.deepEqual(
    [await statusOf(shown), await statusOf(other), await statusOf(running), await statusOf(failed)],
    ["deleted", "completed", "processing", "failed"],
  );
  assert.equal((await telemetryOf(shown)).clearedFrom, "completed");
  // An empty list names nothing.
  await hideFinishedJobs(new Date(), []);
  assert.equal(await statusOf(other), "completed");
});

test("the list's reads sweep at most once a minute", async () => {
  await setQueueChoices({ cleanup: "1h" });
  const now = Date.now();
  await cleanUpFinishedJobsNowAndThen(now);
  const old = await requestJob("completed", 2 * HOUR);
  await cleanUpFinishedJobsNowAndThen(now + 59_000);
  assert.equal(await statusOf(old), "completed");
  await cleanUpFinishedJobsNowAndThen(now + 60_000);
  assert.equal(await statusOf(old), "deleted");
});
