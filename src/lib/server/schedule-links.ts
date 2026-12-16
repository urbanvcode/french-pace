// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { activitiesFor, dailyGoal, type Activity } from "@/lib/schedule/planner";

export type PromptKind = "writing" | "speaking";
export type ActivityLink = { kind: PromptKind; promptId: string; linkedAt: string };
export type ActivityEvidence = {
  kind: PromptKind;
  promptId: string;
  submissionId: string;
  submittedAt: string;
};

type Linked = Activity & { linkedPrompt?: ActivityLink; evidence?: ActivityEvidence[] };

/** Remember which writing/speaking prompt a planner activity opened. */
export async function linkPromptToActivity(input: {
  scheduleId: string;
  activityId: string;
  kind: PromptKind;
  promptId: string;
}) {
  const days = await db.scheduleDay.findMany({
    where: { scheduleId: input.scheduleId, activitiesJson: { contains: `"${input.activityId}"` } },
  });
  for (const day of days) {
    const activities = activitiesFor(day) as Linked[];
    const found = activities.find((a) => a.id === input.activityId);
    if (!found) continue;
    found.linkedPrompt = { kind: input.kind, promptId: input.promptId, linkedAt: new Date().toISOString() };
    await db.scheduleDay.update({
      where: { id: day.id },
      data: { activitiesJson: JSON.stringify(activities) },
    });
    return true;
  }
  return false;
}

/**
 * A submission for a linked prompt completes its planner activity and is kept
 * as that activity's evidence. Activities ticked by hand keep their check time.
 */
export async function recordLinkedSubmission(kind: PromptKind, promptId: string, submissionId: string) {
  const days = await db.scheduleDay.findMany({
    where: {
      schedule: { active: true },
      activitiesJson: { contains: `"promptId":"${promptId}"` },
    },
  });
  for (const day of days) {
    const activities = activitiesFor(day) as Linked[];
    const found = activities.find(
      (a) => a.linkedPrompt?.promptId === promptId && a.linkedPrompt.kind === kind,
    );
    if (!found) continue;
    const now = new Date().toISOString();
    found.evidence = [...(found.evidence || []), { kind, promptId, submissionId, submittedAt: now }];
    found.checkedAt = found.checkedAt || now;
    found.checked = true;
    const next = { ...day, activitiesJson: JSON.stringify(activities) };
    await db.scheduleDay.update({
      where: { id: day.id },
      data: {
        activitiesJson: next.activitiesJson,
        completed: activities.every((a) => a.checked),
        completedAt: activities.every((a) => a.checked) ? day.completedAt || new Date() : null,
      },
    });
    return { dateKey: day.dateKey, activityId: found.id, goalMet: dailyGoal(next).met };
  }
  return null;
}
