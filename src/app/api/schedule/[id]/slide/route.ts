import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { inferWeekdays, readJson, slideMissed } from "@/lib/schedule/planner";
import { refreshStudyStreak } from "@/lib/schedule/streak";

/**
 * Missed days slide, they don't pile up. For a programme made with this option, unfinished work
 * from before this week (or before today, without a catch-up slot) moves forward from today and
 * the end date moves with it. Validated activities, notes and the past days themselves stay.
 * Safe to call on every visit: with nothing waiting it changes nothing.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { today } = z.object({ today: z.string() }).parse(await jsonBody(req));
    const result = await db.$transaction(
      async (tx) => {
        const schedule = await tx.studySchedule.findUnique({
          where: { id },
          include: { days: { orderBy: { dateKey: "asc" } } },
        });
        if (!schedule) throw new Error("Programme introuvable.");
        const profile = readJson<Record<string, unknown>>(schedule.profileJson, {});
        if (!profile.slideMissed) return null;
        const selectedWeekdays = inferWeekdays(schedule.profileJson, schedule.days);
        const slide = slideMissed(schedule.days, {
          today,
          startDate: schedule.startDate,
          endDate: schedule.endDate,
          hoursPerDay: schedule.hoursPerDay,
          selectedWeekdays,
          catchUpWeekday: Number(profile.catchUpWeekday) || null,
        });
        if (!slide) return null;
        for (const day of slide.days) {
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
        await tx.studySchedule.update({
          where: { id },
          data: {
            endDate: slide.endDate,
            summaryJson: JSON.stringify({
              ...readJson(schedule.summaryJson, {}),
              actualEndDate: slide.days.filter((d) => !d.isRestDay).at(-1)?.dateKey,
            }),
          },
        });
        return { slid: slide.slid, oldEndDate: schedule.endDate, endDate: slide.endDate };
      },
      { timeout: 30000 },
    );
    if (result) await refreshStudyStreak(today);
    return Response.json(result ?? { slid: 0 });
  } catch (error) {
    return failure(error);
  }
}
