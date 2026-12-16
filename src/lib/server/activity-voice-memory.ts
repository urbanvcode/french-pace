// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import type { AudioExercise } from "../activity-audio-exercise";
import type { VoiceCastMemory } from "../activity-voice-cast";
import {
  inheritedActivityVoices,
  recentPremiumVoices,
} from "./activity-audio-versions";

type Attempt = { id: string; scheduleId: string; activityId: string };

/** The day an activity is planned on, from the Planner's day records (on-demand activities
 * included). Undefined when no day lists it. */
async function plannedDay(attempt: Attempt) {
  const day = await db.scheduleDay.findFirst({
    where: {
      scheduleId: attempt.scheduleId,
      activitiesJson: { contains: `"id":${JSON.stringify(attempt.activityId)}` },
    },
    select: { dateKey: true },
  });
  return day?.dateKey;
}

/** The other activities planned on the same day, in any programme: newest attempts first. */
async function sameDayAttemptIds(attempt: Attempt) {
  const dateKey = await plannedDay(attempt);
  if (!dateKey) return [];
  const days = await db.scheduleDay.findMany({
    where: { dateKey },
    select: { scheduleId: true, activitiesJson: true },
  });
  const pairs = days.flatMap((day) => {
    try {
      const activities = JSON.parse(day.activitiesJson) as { id?: unknown }[];
      return activities
        .map((activity) => activity?.id)
        .filter((id): id is string => typeof id === "string" && id !== attempt.activityId)
        .map((activityId) => ({ scheduleId: day.scheduleId, activityId }));
    } catch {
      return [];
    }
  });
  if (!pairs.length) return [];
  const rows = await db.scheduledActivityAttempt.findMany({
    where: { OR: pairs },
    orderBy: { createdAt: "desc" },
    select: { id: true },
    take: 40,
  });
  return rows.map((row) => row.id);
}

/**
 * What the automatic voice cast remembers for one attempt. Kept, in order of priority: this
 * attempt's own recordings (a new version keeps its voices), earlier attempts of the same activity
 * (« Nouvelle pratique »), then the same day's other activities: the same person keeps one voice
 * for the whole day. Recent: every other premium voice heard lately, newest first.
 */
export async function activityVoiceMemory(
  attempt: Attempt,
  exercise: AudioExercise,
): Promise<Required<VoiceCastMemory>> {
  const earlier = await db.scheduledActivityAttempt.findMany({
    where: {
      scheduleId: attempt.scheduleId,
      activityId: attempt.activityId,
      id: { not: attempt.id },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true },
    take: 8,
  });
  const [sameDay, recent] = await Promise.all([
    sameDayAttemptIds(attempt),
    recentPremiumVoices(),
  ]);
  const kept = await inheritedActivityVoices(
    [attempt.id, ...earlier.map((row) => row.id), ...sameDay],
    exercise,
  );
  return { kept, recent };
}
