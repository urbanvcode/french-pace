// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { changeGenerationJob } from "@/lib/generation/runner/jobs";

/**
 * The link between an activity attempt and its generation job, kept apart from the recipes so
 * the queue can stop jobs without loading them. A job's owner names its attempt, so an attempt
 * has one line of jobs and needs no column of its own.
 */
const OWNER_PREFIX = "activity-attempt:";
export const ownerOfAttempt = (attemptId: string) => `${OWNER_PREFIX}${attemptId}`;
export const attemptOfOwner = (owner: string) => owner.slice(OWNER_PREFIX.length);

export const STOPPED_MESSAGE = "Génération arrêtée.";
export const ACTIVE_JOB = ["queued", "processing", "pausing", "paused"];

/** Only an attempt still being generated can fail: a saved one keeps what it has. A stopped run
 * can end late, so it names its lease, and an attempt taken up again since isn't touched. */
export async function failGeneratingAttempt(attemptId: string, message: string, leaseToken?: string | null) {
  await db.scheduledActivityAttempt.updateMany({
    where: { id: attemptId, status: "generating", ...(leaseToken === undefined ? {} : { leaseToken }) },
    data: { status: "failed", error: message, leaseToken: null, leaseUntil: null },
  });
}

/** « Stop all » reaches jobs nobody is waiting for, such as one resumed after a restart. */
export async function stopActivityJobs() {
  const jobs = await db.generationJob.findMany({
    where: { owner: { startsWith: OWNER_PREFIX }, status: { in: ACTIVE_JOB } },
    select: { id: true, owner: true },
  });
  for (const job of jobs) {
    await changeGenerationJob("stop", job.id);
    await failGeneratingAttempt(attemptOfOwner(job.owner), STOPPED_MESSAGE);
  }
}
