// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { REQUEST_RECIPES, requestSeed, requestTelemetry } from "@/lib/ai/request-jobs";
import { queueSettings } from "@/lib/ai/request-settings";
import { hideFinishedOldRows } from "@/lib/ai/old-queue-rows";
import { readTelemetry } from "@/lib/generation/runner/jobs";
import { cleanupAfterMs } from "@/lib/job-queue-settings";

/**
 * Takes finished jobs off the list, as « Retirer » does. It only hides the row: the job keeps what
 * it was, so the usage report still counts it, and what it made is elsewhere and isn't touched.
 * Only a job that finished: one running, waiting, stopped or failed stays until the learner acts.
 * Each write names the status it read, so a job that has changed since is left alone.
 */
const WORD_KIND = "word_add_queue";
const WORD_ENGINE_OWNER = "word-add";

/** Only these rows, when named: dismissing one row or one group of the history. */
type Only = string[] | undefined;
const only = (ids: Only) => (ids ? { id: { in: ids } } : {});

async function hideRequestJobs(before: Date, ids?: Only) {
  const rows = await db.generationJob.findMany({
    where: { recipe: { in: REQUEST_RECIPES }, status: "completed", updatedAt: { lte: before }, ...only(ids) },
  });
  for (const row of rows) {
    // A job with an owner belongs to it: a word still reads how its request ended.
    if (requestSeed(row).owner) continue;
    await db.generationJob.updateMany({
      where: { id: row.id, status: "completed" },
      data: {
        status: "deleted",
        telemetryJson: JSON.stringify({ ...requestTelemetry(row), clearedFrom: "completed", clearedAt: new Date().toISOString() }),
      },
    });
  }
}

async function hideWords(before: Date, ids?: Only) {
  const rows = await db.practiceSession.findMany({
    where: { kind: WORD_KIND, status: "completed", ...only(ids), OR: [{ completedAt: { lte: before } }, { completedAt: null, createdAt: { lte: before } }] },
    select: { id: true },
  });
  for (const row of rows)
    // The saved card stays in `metaJson`, so adding the same word again finds it.
    await db.practiceSession.updateMany({ where: { id: row.id, status: "completed" }, data: { status: "dismissed" } });
}

async function hideEngineWords(before: Date, ids?: Only) {
  const rows = await db.generationJob.findMany({
    where: { owner: WORD_ENGINE_OWNER, status: "completed", updatedAt: { lte: before }, ...only(ids) },
  });
  for (const row of rows)
    await db.generationJob.updateMany({
      where: { id: row.id, status: "completed", telemetryJson: row.telemetryJson },
      data: { telemetryJson: JSON.stringify({ ...(readTelemetry(row.telemetryJson) as object), dismissed: true }) },
    });
}

/**
 * Every finished job that ended by `before`, or only the ones named (« Retirer de la liste » on a
 * row or a group of the history). Only finished jobs: a running, waiting, stopped or failed one is
 * never touched, so dismissing can't stop anything.
 */
export async function hideFinishedJobs(before: Date, ids?: string[]) {
  await hideRequestJobs(before, ids);
  await hideFinishedOldRows(before, ids);
  await hideWords(before, ids);
  await hideEngineWords(before, ids);
}

/** What the learner's setting says should go now. */
export async function cleanUpFinishedJobs(now = Date.now()) {
  const after = cleanupAfterMs((await queueSettings()).cleanup);
  if (after !== null) await hideFinishedJobs(new Date(now - after));
}

const SWEEP_MS = 60_000;
const state = globalThis as typeof globalThis & { frenchprepJobCleanupAt?: number };
/** The list is read every couple of seconds, and a minute's precision is plenty for this. */
export async function cleanUpFinishedJobsNowAndThen(now = Date.now()) {
  if (now - (state.frenchprepJobCleanupAt ?? 0) < SWEEP_MS) return;
  state.frenchprepJobCleanupAt = now;
  await cleanUpFinishedJobs(now);
}
