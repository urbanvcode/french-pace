// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { onDemandActivity, type onDemandSchema } from "@/lib/schedule/on-demand";
import { activitiesFor } from "@/lib/schedule/planner";
import type { z } from "zod";

/** An activity on the day's on-demand list. Sending the same `requestId` again adds nothing. */
export async function addOnDemandActivity(input: z.output<typeof onDemandSchema>) {
  const scheduleId = `on-demand-${input.dateKey}`;
  const activity = onDemandActivity(input);
  let added = true;
  await db.$transaction(async (tx) => {
    await tx.studySchedule.upsert({
      where: { id: scheduleId },
      update: {},
      create: {
        id: scheduleId,
        title: "Pratique à la demande",
        track: "on_demand",
        active: false,
        currentLevel: input.level,
        targetLevel: input.level,
        planMode: "pace",
        hoursPerDay: 0,
        startDate: input.dateKey,
        endDate: input.dateKey,
        profileJson: JSON.stringify({ onDemand: true }),
        summaryJson: "{}",
      },
    });
    const day = await tx.scheduleDay.findUnique({
      where: { scheduleId_dateKey: { scheduleId, dateKey: input.dateKey } },
    });
    if (day) {
      const activities = activitiesFor(day);
      if (activities.some((item) => item.id === activity.id)) {
        added = false;
        return;
      }
      await tx.scheduleDay.update({
        where: { id: day.id },
        data: {
          activitiesJson: JSON.stringify([...activities, activity]),
          totalMinutes: day.totalMinutes + input.minutes,
          isRestDay: false,
          completed: false,
          completedAt: null,
        },
      });
    } else {
      await tx.scheduleDay.create({
        data: {
          scheduleId,
          dateKey: input.dateKey,
          weekNumber: 1,
          dayLabel: "Pratique à la demande",
          totalMinutes: input.minutes,
          activitiesJson: JSON.stringify([activity]),
        },
      });
    }
  });
  return { scheduleId, activityId: activity.id, added };
}
