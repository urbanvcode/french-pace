// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readExercise } from "@/lib/schedule/read-exercise";
import { aiQueueStopAllCount, queueSettings, runAIJob } from "@/lib/ai/request-queue";
import { activityEngineOn } from "./activity-engine";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import type { Provider } from "@/lib/ai/client";
import { activitiesFor, localDate } from "@/lib/schedule/planner";
import { supportsScheduledPractice } from "@/lib/schedule/activity-launch";
import {
  generateActivityAttempt,
  isPreparedRequest,
  PREPARED_REQUEST_PREFIX,
  isAbandonedAttempt,
} from "./scheduled-activities";

/** Failed background preparations allowed per activity before leaving it to the learner. */
const MAX_PREPARATION_FAILURES = 2;
/** Only the current study day is prepared ahead, so background work never crowds the AI queue. */
const DAYS_AHEAD = 1;

let running: Promise<PreparationReport> | null = null;

export type PreparationReport = {
  prepared: string[];
  skipped: string[];
  failed: { activityId: string; error: string }[];
};

/**
 * Activities of the active course's next study days that have no usable
 * content yet. An activity is ready once any attempt holds generated content
 * or is being generated; failed background attempts count towards the retry cap.
 */
export async function activitiesToPrepare(today = localDate()) {
  const schedule = await db.studySchedule.findFirst({
    where: { active: true },
    orderBy: { createdAt: "desc" },
    include: {
      days: { where: { dateKey: { gte: today }, isRestDay: false }, orderBy: { dateKey: "asc" } },
    },
  });
  if (!schedule) return { scheduleId: null, activityIds: [] as string[] };
  const days = schedule.days.slice(0, DAYS_AHEAD);
  const candidates = days.flatMap((day) =>
    activitiesFor(day).filter((a) => !a.checked && supportsScheduledPractice(a)),
  );
  const attempts = await db.scheduledActivityAttempt.findMany({
    where: { scheduleId: schedule.id, activityId: { in: candidates.map((a) => a.id) } },
    select: { activityId: true, status: true, generatedJson: true, schemaVersion: true, requestId: true, leaseUntil: true },
  });
  const activityIds = candidates
    .filter((activity) => {
      const own = attempts.filter((a) => a.activityId === activity.id);
      // Intentionally prepare a replacement for unreadable saved content without
      // waiting for Recréer: background preparation promises usable content.
      // Keep the old attempt; the normal background failure cap still applies.
      const usable = own.some(
        (a) =>
          readExercise(a).status === "readable" ||
          (["pending", "generating", "evaluating"].includes(a.status) && !isAbandonedAttempt(a)),
      );
      const preparedFailures = own.filter(
        (a) => a.status === "failed" && isPreparedRequest(a.requestId),
      ).length;
      return !usable && preparedFailures < MAX_PREPARATION_FAILURES;
    })
    .map((a) => a.id);
  return { scheduleId: schedule.id, activityIds };
}

/**
 * Prepares independent activities up to the configured limit so a learner finds
 * content immediately. Only one run exists at a time; later calls join it.
 */
export function prepareUpcomingActivities(
  provider: Provider,
  generator?: Parameters<typeof generateActivityAttempt>[1],
): Promise<PreparationReport> {
  if (provider === "manual")
    return Promise.resolve({ prepared: [], skipped: [], failed: [] });
  running ??= (async () => {
    const report: PreparationReport = { prepared: [], skipped: [], failed: [] };
    try {
      const { scheduleId, activityIds } = await activitiesToPrepare();
      if (!scheduleId) return report;
      const days = await db.scheduleDay.findMany({ where: { scheduleId } });
      const activities = days.flatMap(activitiesFor);
      const waiting = new Set(activityIds);
      const stopCount = aiQueueStopAllCount();
      const active = new Map<string, Promise<void>>();
      const prepare = async (activityId: string) => {
        try {
          const make = () =>
            generateActivityAttempt(
              { scheduleId, activityId, requestId: `${PREPARED_REQUEST_PREFIX}${randomUUID()}`, provider },
              generator,
            );
          // On the engine the calls have no queue row of their own, so the whole preparation
          // gets one: the job bar shows it, and its Stop reaches the job. Its saved outcome is
          // the job's status and the attempt's, not just this in-memory report.
          const activity = activities.find((item) => item.id === activityId);
          if (activity && activityEngineOn(activity, provider, undefined, generator))
            await runAIJob(`Préparation : ${activity.title}`, make);
          else await make();
          report.prepared.push(activityId);
        } catch (error) {
          report.failed.push({
            activityId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      };
      while (waiting.size || active.size) {
        const config = await queueSettings();
        // « Stop all » stopped the rows being prepared; it must also stop the loop from
        // starting the next activity.
        if (aiQueueStopAllCount() !== stopCount) { report.skipped.push(...waiting); break; }
        if (config.paused) { report.skipped.push(...waiting); break; }
        for (const activityId of waiting) {
          if (active.size >= config.maxConcurrent) break;
          const dependencies = activities.find((a) => a.id === activityId)?.brief?.sourceActivityIds || [];
          if (dependencies.some((id) => id !== activityId && (waiting.has(id) || active.has(id)))) continue;
          waiting.delete(activityId);
          const task = prepare(activityId).finally(() => active.delete(activityId));
          active.set(activityId, task);
        }
        if (!active.size) { report.skipped.push(...waiting); break; }
        await Promise.race(active.values());
      }
      await Promise.all(active.values());

      return report;
    } finally {
      running = null;
    }
  })();
  return running;
}
