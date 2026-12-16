// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { gentleDay, inferWeekdays, readJson } from "@/lib/schedule/planner";
import { refreshStudyStreak } from "@/lib/schedule/streak";

/**
 * « Reprendre en douceur » (30 Nov 2026), offered by the day's welcome after a break: today becomes
 * half a session, and everything not done (today's and the missed days') moves forward from today in
 * order; the end date moves with it. Validated activities, notes and past days stay as they are.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { today } = z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(await jsonBody(req));
    const result = await db.$transaction(
      async (tx) => {
        const schedule = await tx.studySchedule.findUnique({
          where: { id },
          include: { days: { orderBy: { dateKey: "asc" } } },
        });
        if (!schedule) throw new Error("Programme introuvable.");
        const profile = readJson<Record<string, unknown>>(schedule.profileJson, {});
        const plan = gentleDay(schedule.days, {
          today,
          startDate: schedule.startDate,
          endDate: schedule.endDate,
          hoursPerDay: schedule.hoursPerDay,
          selectedWeekdays: inferWeekdays(schedule.profileJson, schedule.days),
          catchUpWeekday: Number(profile.catchUpWeekday) || null,
        });
        for (const day of plan.days) {
          const original = schedule.days.find((d) => d.dateKey === day.dateKey);
          if (original?.completed) continue;
          const data = {
            weekNumber: day.weekNumber,
            dayLabel: day.dayLabel || "Séance",
            themeLabel: day.themeLabel,
            activitiesJson: day.activitiesJson,
            totalMinutes: day.totalMinutes,
            completed: day.completed,
            completedAt: day.completed ? (original?.completedAt ?? new Date()) : null,
            isRestDay: day.isRestDay,
            notesJson: day.notesJson || "{}",
          };
          await tx.scheduleDay.upsert({
            where: { scheduleId_dateKey: { scheduleId: id, dateKey: day.dateKey } },
            create: { ...data, scheduleId: id, dateKey: day.dateKey },
            update: data,
          });
        }
        await tx.studySchedule.update({ where: { id }, data: { endDate: plan.endDate } });
        return { moved: plan.movedActivities, oldEndDate: schedule.endDate, endDate: plan.endDate };
      },
      { timeout: 30000 },
    );
    await refreshStudyStreak(today);
    return Response.json(result);
  } catch (error) {
    return failure(error);
  }
}
