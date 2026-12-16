// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { handleAction } from "../src/lib/generation/api/http";
import { TEST_RECIPE } from "../src/lib/generation/api/test-recipe";
import {
  changeGenerationJob,
  claimNextJob,
  enqueueGenerationJob,
  jobControllers,
} from "../src/lib/generation/runner/jobs";

process.env.FRENCHPREP_GENERATION_TEST_RECIPES = "1";

test("Stop still applies when a queued job is claimed after the action reads it", async (t) => {
  const id = await enqueueGenerationJob({
    owner: "app",
    recipe: TEST_RECIPE,
    provider: "test",
  });
  const controller = new AbortController();
  const real = db.$transaction.bind(db) as (
    ...args: unknown[]
  ) => Promise<unknown>;
  const client = db as unknown as {
    $transaction: (...args: unknown[]) => Promise<unknown>;
  };
  t.after(async () => {
    client.$transaction = real;
    jobControllers.delete(id);
  });
  let forced = false;
  client.$transaction = async (...args) => {
    if (!forced) {
      forced = true;
      assert.equal(
        (await claimNextJob([TEST_RECIPE], "claimed-during-stop"))?.id,
        id,
      );
      jobControllers.set(id, controller);
      await db.generationPart.create({
        data: { jobId: id, key: "draft", inputHash: "fake", status: "running" },
      });
    }
    return real(...args);
  };
  const response = await handleAction(id, "stop");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "stopped");
  const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
  assert.equal(row.status, "stopped");
  assert.equal(row.leaseToken, null);
  assert.equal(controller.signal.aborted, true);
  const part = await db.generationPart.findUniqueOrThrow({
    where: { jobId_key: { jobId: id, key: "draft" } },
  });
  assert.equal(part.status, "pending");
  assert.equal(forced, true);
});

test("Stop does not overwrite or abort a job completed between its read and write", async (t) => {
  const id = await enqueueGenerationJob({
    owner: "app",
    recipe: TEST_RECIPE,
    provider: "test",
  });
  const controller = new AbortController();
  jobControllers.set(id, controller);
  const real = db.$transaction.bind(db) as (
    ...args: unknown[]
  ) => Promise<unknown>;
  const client = db as unknown as {
    $transaction: (...args: unknown[]) => Promise<unknown>;
  };
  t.after(async () => {
    client.$transaction = real;
    jobControllers.delete(id);
  });
  let forced = false;
  client.$transaction = async (...args) => {
    if (!forced) {
      forced = true;
      await db.generationJob.update({
        where: { id },
        data: { status: "completed" },
      });
    }
    return real(...args);
  };
  const response = await handleAction(id, "stop");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "completed");
  assert.equal(
    controller.signal.aborted,
    false,
    "a failed conditional Stop must not signal a different state",
  );
  assert.equal(forced, true);
});

test("Stop signals its captured run when Retry registers a replacement before the abort is delivered", async (t) => {
  const id = await enqueueGenerationJob({
    owner: "app",
    recipe: TEST_RECIPE,
    provider: "test",
  });
  await claimNextJob([TEST_RECIPE], "old-run");
  const oldController = new AbortController();
  const newController = new AbortController();
  jobControllers.set(id, oldController);
  const real = db.$transaction.bind(db) as (
    ...args: unknown[]
  ) => Promise<unknown>;
  const client = db as unknown as {
    $transaction: (...args: unknown[]) => Promise<unknown>;
  };
  t.after(async () => {
    client.$transaction = real;
    jobControllers.delete(id);
  });
  let forced = false;
  client.$transaction = async (...args) => {
    const inject = !forced;
    forced = true;
    const result = await real(...args);
    if (inject) {
      await changeGenerationJob("retry", id);
      assert.equal((await claimNextJob([TEST_RECIPE], "new-run"))?.id, id);
      jobControllers.set(id, newController);
    }
    return result;
  };
  const response = await handleAction(id, "stop");
  assert.equal(response.status, 200);
  assert.equal(oldController.signal.aborted, true);
  assert.equal(newController.signal.aborted, false);
  const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
  assert.equal(row.status, "processing");
  assert.equal(row.leaseToken, "new-run");
});
