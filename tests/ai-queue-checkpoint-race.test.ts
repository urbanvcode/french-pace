// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { queuedGeneration } from "../src/lib/ai/request-queue";
import { createRequestJob, REQUEST_PART } from "../src/lib/ai/request-jobs";

// Two identical calls run in parallel in one job. The first is slow to read its saved
// result and only gets the answer after the second has finished and saved its own.

test("a parallel identical call doesn't take the result another call of this run just saved", async (t) => {
  const job = {
    id: await createRequestJob({ path: "", method: "DIRECT", body: "{}", contentType: "application/json" }, "Course", { direct: true }),
  };
  const { scopes } = (globalThis as unknown as {
    frenchprepAIQueue: { scopes: { run: <T>(scope: unknown, run: () => T) => T } };
  }).frenchprepAIQueue;

  let paid = 0;
  let secondSaved!: () => void;
  const saved = new Promise<void>((resolve) => (secondSaved = resolve));
  // Only the first checkpoint read waits, and it waits for the second call's saved row.
  const client = db as unknown as { generationPart: { findUnique: (args: { where: { jobId_key?: { key: string } } }) => Promise<unknown> } };
  const delegate = db.generationPart;
  let reads = 0;
  client.generationPart = new Proxy(delegate, {
    get(target, key, receiver) {
      if (key !== "findUnique") return Reflect.get(target, key, receiver);
      return async (args: { where: { jobId_key?: { key: string } } }) => {
        if (args.where.jobId_key?.key === REQUEST_PART && reads++ === 0) await saved;
        return target.findUnique(args as never);
      };
    },
  }) as never;
  t.after(() => void (client.generationPart = delegate as never));

  const run = (prompt: string) => queuedGeneration("gemini", prompt, {}, async () => `${prompt}:${++paid}`);
  const results = await scopes.run({ id: job.id, cursor: 0, controller: new AbortController() }, () => {
    const first = run("same");
    const second = run("same").finally(() => secondSaved());
    return Promise.all([first, second]);
  });

  assert.equal(paid, 2, "each call of a first run makes its own request");
  assert.deepEqual([...results].sort(), ["same:1", "same:2"]);

  // A later replay of the same job still reuses both, in order.
  const replayed = await scopes.run({ id: job.id, cursor: 0, controller: new AbortController() }, () =>
    Promise.all([run("same"), run("same")]),
  );
  assert.equal(paid, 2, "a replay reuses every saved call");
  assert.deepEqual([...replayed].sort(), ["same:1", "same:2"]);
});
