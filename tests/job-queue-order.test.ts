// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import base, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { changeAIQueue, setQueueConcurrency } from "../src/lib/ai/request-queue";
import { JobNotQueued, changeGenerationJob, claimNextJob, moveQueuedJob, movedOrder } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import { jobListItems } from "../src/lib/job-list";
import { changeWordAddJob, listWordAddJobs, moveWordAddJob, runWordAddQueue } from "../src/lib/server/word-add-queue";

const test = (name: string, run: () => Promise<void> | void) => base(name, { timeout: 30_000 }, run);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
async function until(what: string, check: () => unknown | Promise<unknown>, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${what}`);
}
const RECIPE = "order-test";
let tick = 0;
/** Each older than the next by a clear gap, as `createdAt` decides among jobs not moved. */
async function seed(id: string, extra: { recipe?: string; owner?: string; status?: string } = {}) {
  await db.generationJob.create({
    data: {
      id,
      owner: extra.owner ?? "order",
      recipe: extra.recipe ?? RECIPE,
      provider: "none",
      status: extra.status ?? "queued",
      deadlineAt: new Date(Date.now() + 60_000),
      createdAt: new Date(Date.now() - 3_600_000 + ++tick * 1_000),
    },
  });
}
const row = (id: string) => db.generationJob.findUniqueOrThrow({ where: { id } });
async function claimAll(recipes = [RECIPE]) {
  const order: string[] = [];
  for (;;) {
    const job = await claimNextJob(recipes, `token-${order.length}`);
    if (!job) return order;
    order.push(job.id);
  }
}
afterEach(async () => {
  await changeAIQueue("resume");
  await setQueueConcurrency(3);
  await db.generationJob.deleteMany();
  await db.practiceSession.deleteMany({ where: { kind: "word_add_queue" } });
});

test("with nothing moved, jobs go oldest first, as before", async () => {
  for (const id of ["a", "b", "c"]) await seed(id);
  assert.deepEqual(await claimAll(), ["a", "b", "c"]);
});

test("the new order of a list", () => {
  const ids = ["a", "b", "c", "d"];
  assert.deepEqual(movedOrder(ids, "c", "next"), ["c", "a", "b", "d"]);
  assert.deepEqual(movedOrder(ids, "c", "up"), ["a", "c", "b", "d"]);
  assert.deepEqual(movedOrder(ids, "a", "next"), ids);
  assert.deepEqual(movedOrder(ids, "a", "up"), ids);
  assert.deepEqual(movedOrder(ids, "z", "up"), ids);
});

test("Run next: it goes first, and the rest keep their order", async () => {
  for (const id of ["a", "b", "c", "d"]) await seed(id);
  await moveQueuedJob("c", "next");
  assert.deepEqual(await claimAll(), ["c", "a", "b", "d"]);
});

test("Move up: one place at a time, and again", async () => {
  for (const id of ["a", "b", "c", "d"]) await seed(id);
  await moveQueuedJob("d", "up");
  assert.deepEqual((await db.generationJob.findMany({ where: { queueRank: { not: null } } })).length, 4);
  await moveQueuedJob("d", "up");
  assert.deepEqual(await claimAll(), ["a", "d", "b", "c"]);
});

test("moving more than one holds: the last Run next is first, and a new job comes after every moved one", async () => {
  for (const id of ["a", "b", "c"]) await seed(id);
  await moveQueuedJob("b", "next");
  await moveQueuedJob("c", "next");
  await seed("later");
  assert.deepEqual(await claimAll(), ["c", "b", "a", "later"]);
});

test("the order holds across a restart: a new worker reads it from the database", async () => {
  await setQueueConcurrency(1);
  for (const id of ["a", "b", "c"]) await seed(id);
  await moveQueuedJob("c", "next");
  const ran: string[] = [];
  const gates: (() => void)[] = [];
  const recipes = new Map([
    [
      RECIPE,
      async ({ jobId }: { jobId: string }) => {
        ran.push(jobId);
        await new Promise<void>((resolve) => gates.push(resolve));
      },
    ],
  ]);
  const first = createGenerationWorker({ recipes: recipes as never, pollMs: 2 ** 31 - 1, wakeWhenFree: true, sweepUnknownRecipes: false });
  await until("the first job", () => ran.length === 1);
  assert.deepEqual(ran, ["c"]);
  // Letting go on shutdown puts it back in the running state with no lease, for the next worker.
  await first.close();
  gates.splice(0);
  ran.length = 0;
  await db.generationJob.delete({ where: { id: "c" } });
  const second = createGenerationWorker({ recipes: recipes as never, pollMs: 2 ** 31 - 1, wakeWhenFree: true, sweepUnknownRecipes: false });
  await until("the next job", () => ran.length === 1);
  assert.deepEqual(ran, ["a"]);
  gates.splice(0).forEach((open) => open());
  await until("the last job", () => ran.length === 2);
  assert.deepEqual(ran, ["a", "b"]);
  gates.splice(0).forEach((open) => open());
  await second.close();
});

test("the worker's cap holds whatever the order", async () => {
  await setQueueConcurrency(2);
  for (const id of ["a", "b", "c", "d"]) await seed(id);
  await moveQueuedJob("d", "next");
  let running = 0;
  let peak = 0;
  const started: string[] = [];
  const gates: (() => void)[] = [];
  const recipes = new Map([
    [
      RECIPE,
      async ({ jobId }: { jobId: string }) => {
        started.push(jobId);
        running++;
        peak = Math.max(peak, running);
        await new Promise<void>((resolve) => gates.push(resolve));
        running--;
      },
    ],
  ]);
  const worker = createGenerationWorker({ recipes: recipes as never, pollMs: 2 ** 31 - 1, wakeWhenFree: true, sweepUnknownRecipes: false });
  try {
    await until("the slots to fill", () => running === 2);
    await sleep(150);
    assert.equal(peak, 2);
    // d was moved ahead, so d and a are claimed. Two claimed jobs can begin in either order.
    assert.deepEqual([...started].sort(), ["a", "d"]);
  } finally {
    gates.splice(0).forEach((open) => open());
    await worker.close();
  }
});

test("a job left by a dead worker goes ahead of a moved one, so it can't be starved", async () => {
  await seed("moved");
  await seed("other");
  await moveQueuedJob("other", "next");
  await seed("orphan", { status: "processing" });
  await db.generationJob.update({ where: { id: "orphan" }, data: { leaseToken: "gone", leaseUntil: new Date(Date.now() - 1_000) } });
  assert.deepEqual(await claimAll(), ["orphan", "other", "moved"]);
});

test("an orphan isn't starved by a long queue either", async () => {
  for (let index = 0; index < 12; index++) await seed(`q${index}`);
  await seed("orphan", { status: "processing" });
  assert.equal((await claimNextJob([RECIPE], "t"))?.id, "orphan");
});

test("a moved job past the first ten still goes first", async () => {
  for (let index = 0; index < 12; index++) await seed(`q${index}`);
  await moveQueuedJob("q11", "next");
  assert.equal((await claimNextJob([RECIPE], "t"))?.id, "q11");
});

test("with takeover off, an orphan isn't claimed, whatever the order", async () => {
  await seed("waiting");
  await seed("orphan", { status: "processing" });
  assert.equal((await claimNextJob([RECIPE], "t", undefined, [], { takeOver: false }))?.id, "waiting");
  assert.equal(await claimNextJob([RECIPE], "u", undefined, [], { takeOver: false }), null);
});

test("moving changes only the order: no lease, deadline or age", async () => {
  for (const id of ["a", "b"]) await seed(id);
  const before = await row("b");
  await moveQueuedJob("b", "next");
  const after = await row("b");
  assert.equal(after.queueRank, 1);
  assert.deepEqual(
    [after.status, after.leaseToken, after.leaseUntil, after.deadlineAt, after.createdAt, after.telemetryJson],
    [before.status, before.leaseToken, before.leaseUntil, before.deadlineAt, before.createdAt, before.telemetryJson],
  );
});

test("only a queued job can move", async () => {
  for (const status of ["processing", "pausing", "paused", "failed", "stopped", "completed"]) {
    await seed(status, { status });
    await assert.rejects(moveQueuedJob(status, "next"), JobNotQueued, status);
    assert.equal((await row(status)).queueRank, null);
    assert.equal((await row(status)).status, status);
  }
  await assert.rejects(moveQueuedJob("nothing", "up"), JobNotQueued);
});

test("a retried job goes back to the normal order", async () => {
  for (const id of ["a", "b"]) await seed(id);
  await moveQueuedJob("b", "next");
  await changeGenerationJob("stop", "b");
  await changeGenerationJob("retry", "b");
  assert.equal((await row("b")).queueRank, null);
  assert.deepEqual(await claimAll(), ["a", "b"]);
});

test("a job paused and resumed keeps its place", async () => {
  for (const id of ["a", "b"]) await seed(id);
  await moveQueuedJob("b", "next");
  await changeGenerationJob("pause", "b");
  await changeGenerationJob("resume", "b");
  assert.deepEqual(await claimAll(), ["b", "a"]);
});

test("next means next in its own pool: another pool's order is untouched and nothing is held back", async () => {
  await seed("mine-1");
  await seed("mine-2");
  await seed("theirs-1", { recipe: "other-recipe" });
  await seed("theirs-2", { recipe: "other-recipe" });
  await moveQueuedJob("mine-2", "next");
  assert.equal((await row("theirs-1")).queueRank, null);
  assert.deepEqual(await claimAll(["other-recipe"]), ["theirs-1", "theirs-2"]);
  assert.deepEqual(await claimAll(), ["mine-2", "mine-1"]);
});

test("a job of another owner isn't moved along", async () => {
  await seed("mine-1");
  await seed("word", { owner: "tutor-turn" });
  await seed("mine-2");
  await moveQueuedJob("mine-2", "next");
  assert.equal((await row("word")).queueRank, null);
  assert.equal((await row("mine-1")).queueRank, 2);
});

test("two moves at once both land, and nothing is lost", async () => {
  for (const id of ["a", "b", "c", "d"]) await seed(id);
  await Promise.all([moveQueuedJob("c", "next"), moveQueuedJob("d", "next")]);
  const order = await claimAll();
  assert.deepEqual([...order].sort(), ["a", "b", "c", "d"]);
  assert.deepEqual(order.slice(2), ["a", "b"]);
});

// ---- Word rows, in the row's JSON ----------------------------------------------------------

async function word(query: string, status = "queued") {
  const id = `word-add-${query}`;
  await db.practiceSession.create({
    data: { id, kind: "word_add_queue", status, createdAt: new Date(Date.now() - 3_600_000 + ++tick * 1_000), questionsJson: JSON.stringify({ query, contextSentence: "", provider: "manual" }), metaJson: "{}" },
  });
  return id;
}
const wordsInOrder = async () =>
  jobListItems({ jobs: [], words: await listWordAddJobs(), settings: { paused: false, autoClose: false } })
    .filter((item) => item.status === "queued")
    .sort((a, b) => a.place! - b.place!)
    .map((item) => item.title);

test("a word row moves by a rank in its JSON, and the list reads it", async () => {
  await changeAIQueue("pause");
  for (const query of ["a", "b", "c"]) await word(query);
  await moveWordAddJob("word-add-c", "next");
  assert.deepEqual(await wordsInOrder(), ["c", "a", "b"]);
  await moveWordAddJob("word-add-b", "up");
  assert.deepEqual(await wordsInOrder(), ["c", "b", "a"]);
  const saved = await db.practiceSession.findUniqueOrThrow({ where: { id: "word-add-c" } });
  assert.equal(JSON.parse(saved.metaJson!).queueRank, 1);
  assert.equal(saved.status, "queued");
});

test("only a queued word can move, and a retried word goes back to the normal order", async () => {
  await changeAIQueue("pause");
  const failed = await word("f", "failed");
  await assert.rejects(moveWordAddJob(failed, "next"), JobNotQueued);
  await word("a");
  await word("b");
  await moveWordAddJob("word-add-b", "next");
  await changeWordAddJob("word-add-b", "stop");
  await changeWordAddJob("word-add-b", "retry");
  assert.deepEqual(await wordsInOrder(), ["a", "b"]);
});

test("the word queue starts the moved word first", async () => {
  await setQueueConcurrency(1);
  for (const query of ["a", "b", "c"]) await word(query);
  await moveWordAddJob("word-add-c", "next");
  // With one slot, the first word to leave the queue is the one claimed first. AI is blocked in
  // tests, so each word ends quickly and pays for nothing.
  const running = runWordAddQueue();
  let moved: string[] = [];
  await until("a word to start", async () => {
    const rows = await db.practiceSession.findMany({ where: { kind: "word_add_queue", status: { not: "queued" } }, select: { id: true } });
    moved = rows.map((row) => row.id);
    return moved.length > 0;
  });
  assert.ok(moved.includes("word-add-c"), `the moved word went first, saw ${moved}`);
  assert.ok(moved.length === 1 || !moved.includes("word-add-b"), `in order, saw ${moved}`);
  await changeAIQueue("delete");
  await db.practiceSession.updateMany({ where: { kind: "word_add_queue" }, data: { status: "dismissed" } });
  await running;
});

// ---- The list --------------------------------------------------------------------------------

test("the list gives each queued job its place in its own pool", () => {
  const at = (ms: number) => new Date(1_000_000 + ms).toISOString();
  const items = jobListItems({
    jobs: [
      { id: "r1", label: "R1", status: "queued", createdAt: at(1), queueRank: null },
      { id: "r2", label: "R2", status: "queued", createdAt: at(2), queueRank: 1 },
      { id: "run", label: "Run", status: "processing", createdAt: at(0), queueRank: null },
    ],
    words: [
      { id: "word-add-1", word: "mot", status: "queued", createdAt: at(1) },
      { id: "job-word", word: "fiche", status: "queued", createdAt: at(2) },
    ],
    settings: { paused: false, autoClose: false },
  });
  const places = Object.fromEntries(items.map((item) => [item.id, [item.place, item.placeOf]]));
  assert.deepEqual(places, {
    r1: [2, 2],
    r2: [1, 2],
    run: [undefined, undefined],
    "word-add-1": [1, 1],
    "job-word": [1, 1],
  });
});
