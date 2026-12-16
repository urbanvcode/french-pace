// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFile } from "node:fs/promises";
import { db } from "@/lib/db";
import { dataPath } from "@/lib/runtime-paths";
import type { Activity } from "@/lib/schedule/planner";
import { writeFileAtomic } from "./atomic-file";
import { listScheduledActivities } from "./scheduled-activities";

/** One saved version: the exact practice the learner liked, kept to come back to. */
type SavedEntry = { attemptId: string; savedAt: string };

const file = () => dataPath("saved-activities.json");

async function readSaved(): Promise<SavedEntry[]> {
  try {
    const parsed = JSON.parse(await readFile(file(), "utf8")) as { saved?: SavedEntry[] };
    return Array.isArray(parsed.saved)
      ? parsed.saved.filter((entry) => typeof entry?.attemptId === "string" && typeof entry?.savedAt === "string")
      : [];
  } catch {
    return [];
  }
}

// Saves arrive one at a time, so two quick clicks never lose one another.
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>) {
  const next = queue.then(work, work);
  queue = next.catch(() => {});
  return next;
}

/** Saves or unsaves one version; resolves with the saved ids after the change. */
export function setActivitySaved(attemptId: string, saved: boolean) {
  return serial(async () => {
    if (saved) await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: attemptId }, select: { id: true } });
    const list = (await readSaved()).filter((entry) => entry.attemptId !== attemptId);
    if (saved) list.unshift({ attemptId, savedAt: new Date().toISOString() });
    await writeFileAtomic(file(), JSON.stringify({ saved: list }, null, 2), { encoding: "utf8" });
    return list.map((entry) => entry.attemptId);
  });
}

/**
 * The saved versions as Activités tasks: each one opens its own version, with the activity's card
 * as the plan has it today. A version whose activity left the plan still opens from its own copy.
 * Versions deleted since are left out.
 */
export async function listSavedActivities() {
  const saved = await readSaved();
  if (!saved.length) return [];
  const attempts = await db.scheduledActivityAttempt.findMany({
    where: { id: { in: saved.map((entry) => entry.attemptId) } },
    select: { id: true, scheduleId: true, activityId: true, activityJson: true, status: true, createdAt: true, updatedAt: true, completedAt: true },
  });
  const byId = new Map(attempts.map((attempt) => [attempt.id, attempt]));
  const tasks = await listScheduledActivities();
  const plan = new Map(tasks.map((task) => [`${task.scheduleId}:${task.activity.id}`, task]));
  return saved.flatMap(({ attemptId, savedAt }) => {
    const attempt = byId.get(attemptId);
    if (!attempt) return [];
    const planned = plan.get(`${attempt.scheduleId}:${attempt.activityId}`);
    let activity: Activity;
    try {
      activity = planned?.activity ?? (JSON.parse(attempt.activityJson) as Activity);
    } catch {
      return [];
    }
    return [
      {
        scheduleId: attempt.scheduleId,
        scheduleTitle: planned?.scheduleTitle,
        custom: planned?.custom,
        dateKey: planned?.dateKey ?? attempt.createdAt.toISOString().slice(0, 10),
        activity,
        resumeAttemptId: attempt.id,
        resumeStatus: attempt.status,
        reportAttemptId: attempt.status === "completed" ? attempt.id : null,
        lastAttemptedAt: attempt.updatedAt.toISOString(),
        lastCorrectedAt: attempt.completedAt?.toISOString() ?? null,
        checkedAt: planned?.checkedAt ?? null,
        savedAttemptId: attempt.id,
        savedAt,
        versionCreatedAt: attempt.createdAt.toISOString(),
      },
    ];
  });
}
