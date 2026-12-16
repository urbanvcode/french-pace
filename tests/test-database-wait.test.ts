// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { db } from "../src/lib/db";
import { isolatedTestEnvironment } from "../scripts/test-environment.mjs";

// Another test file's slow disk commit holds the database's write lock for seconds. Prisma's default
// wait is 5 s, after which the query fails with « Socket timeout » and a job worker drops its write,
// leaving the job « processing » until its 30 s lease ends (generation-api.test.ts timed out that way).
test("a write that has to wait several seconds for another writer's lock still lands", async () => {
  // The holder is a client of the same file too: its own COMMIT has to wait for any reader that is
  // inside the file at that moment (the app's workers poll it), or it fails at once with « database
  // is locked » (default wait: none). So it gets the same long wait; the write under test is the
  // one that must not lose.
  const holder = new DatabaseSync(isolatedTestEnvironment().database, { timeout: 30_000 });
  holder.exec("BEGIN IMMEDIATE");
  let commitFailed: unknown = null;
  const release = setTimeout(() => {
    try {
      holder.exec("COMMIT");
    } catch (error) {
      commitFailed = error;
    }
  }, 6500);
  try {
    const started = Date.now();
    await db.generationJob.updateMany({ where: { id: "no-such-job" }, data: { status: "failed" } });
    assert.ok(Date.now() - started >= 5000, "it did wait for the lock");
    assert.equal(commitFailed, null, "the holder released the lock");
  } finally {
    clearTimeout(release);
    try {
      holder.exec("COMMIT");
    } catch {}
    holder.close();
  }
});
