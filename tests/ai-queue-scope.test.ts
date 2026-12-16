// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import base, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import {
  abortError,
  aiQueueRowHeld,
  aiQueueSignal,
  changeAIQueue,
  listAIQueueJobs,
  runAIJob,
  withAIQueue,
} from "../src/lib/ai/request-queue";

/**
 * Engine code that runs inside a request (activities, lesson creator) follows its request
 * through these three. Since Q.1 the request is a job, not a queue row, and they must mean the
 * same as before, on both ways a request runs.
 */
const test = (name: string, run: () => Promise<void> | void) => base(name, { timeout: 30_000 }, run);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
async function until(what: string, check: () => unknown | Promise<unknown>) {
  const end = Date.now() + 15_000;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(15);
  }
  throw new Error(`Timed out waiting for ${what}`);
}
let names = 0;
const post = () =>
  new Request(`http://127.0.0.1:3000/api/test/scope-${++names}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ provider: "test" }),
  });
const idOf = async (label: string) => (await listAIQueueJobs()).find((job) => job.label === label)!.id;

afterEach(async () => {
  await changeAIQueue("delete");
  await db.generationJob.deleteMany();
});

test("outside any request, nothing is held and there is no stop to follow", async () => {
  assert.equal(aiQueueSignal(), undefined);
  assert.equal(await aiQueueRowHeld(), false);
});

/** Waits while `seen` is watched from inside the request, as `followJob` does. */
for (const [way, begin] of [
  ["a route on the worker", (label: string, work: () => Promise<void>) =>
    withAIQueue(label, async () => {
      await work();
      return Response.json({ ok: true });
    })(post())],
  ["a job with no route", (label: string, work: () => Promise<void>) => runAIJob(label, work)],
] as const) {
  test(`on ${way}: pause is seen as held, resume as not, with the same stop signal throughout`, async () => {
    const seen: { held?: boolean; aborted?: boolean } = {};
    let done = false;
    const label = `Suivi ${way}`;
    const running = begin(label, async () => {
      const stop = aiQueueSignal();
      assert.ok(stop, "code inside a request can see its stop");
      // Bounded, so a failed test below can't leave this running and hold up the whole file.
      const end = Date.now() + 25_000;
      while (!done && Date.now() < end) {
        seen.held = await aiQueueRowHeld();
        seen.aborted = stop.aborted;
        await sleep(15);
      }
    });
    await until("the request to be followed", () => seen.held === false);
    const id = await idOf(label);
    await changeAIQueue("pause", id);
    await until("the pause to be seen", () => seen.held === true);
    assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "paused", "seeing it settles the pause");
    await sleep(100);
    assert.equal(seen.held, true, "and it stays held");
    await changeAIQueue("resume", id);
    await until("the resume to be seen", () => seen.held === false);
    assert.equal(seen.aborted, false);
    done = true;
    await running;
    assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  });

  test(`on ${way}: Stop reaches the signal, and the code's stop error ends the request as stopped`, async () => {
    const label = `Arrêt ${way}`;
    let following = false;
    const running = Promise.resolve(
      begin(label, async () => {
        const stop = aiQueueSignal()!;
        following = true;
        await new Promise<void>((resolve) => stop.addEventListener("abort", () => resolve(), { once: true }));
        throw abortError();
      }),
    ).catch((error: Error) => error);
    await until("the request to run", () => following);
    const id = await idOf(label);
    await changeAIQueue("stop", id);
    const ended = await running;
    const stoppedAnswer = ended instanceof Response ? ended.status === 409 : ended instanceof Error && ended.name === "AbortError";
    assert.ok(stoppedAnswer, "the caller is told it stopped");
    await sleep(100);
    assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "stopped");
  });
}
