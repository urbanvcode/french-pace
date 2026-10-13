import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import {
  inferWeekdays,
  readJson,
  rescheduleRemaining,
} from "@/lib/schedule/planner";
import { refreshStudyStreak } from "@/lib/schedule/streak";

const input = z.object({
  mode: z.enum(["preview", "apply"]),
  today: z.string(),
  hoursPerDay: z.number().min(0.5).max(3.5),
  selectedWeekdays: z
    .array(z.number().int().min(1).max(7))
    .min(1)
    .max(7)
    .optional(),
  token: z.string().optional(),
});
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const b = input.parse(await jsonBody(req));
    const result = await db.$transaction(
      async (tx) => {
        const schedule = await tx.studySchedule.findUnique({
          where: { id },
          include: { days: { orderBy: { dateKey: "asc" } } },
        });
        if (!schedule) throw new Error("Programme introuvable.");
        const selectedWeekdays =
          b.selectedWeekdays ??
          inferWeekdays(schedule.profileJson, schedule.days);
        const config = {
          today: b.today,
          startDate: schedule.startDate,
          endDate: schedule.endDate,
          hoursPerDay: b.hoursPerDay,
          selectedWeekdays,
          planMode: schedule.planMode as "pace" | "goal",
          backlog:
            readJson<{
              unallocatedActivities?: import("@/lib/schedule/planner").Activity[];
            }>(schedule.profileJson, {}).unallocatedActivities || [],
        };
        const token = createHash("sha256")
          .update(JSON.stringify({ schedule, config }))
          .digest("hex");
        if (b.mode === "apply" && b.token !== token)
          return { stale: true as const };
        const preview = rescheduleRemaining(schedule.days, config);
        if (b.mode === "apply") {
          for (const day of preview.days) {
            const original = schedule.days.find(
              (d) => d.dateKey === day.dateKey,
            );
            if (original?.completed) continue;
            const data = {
              weekNumber: day.weekNumber,
              dayLabel: day.dayLabel || "Séance",
              themeLabel: day.themeLabel,
              activitiesJson: day.activitiesJson,
              totalMinutes: day.totalMinutes,
              completed: day.completed,
              completedAt: day.completed
                ? (original?.completedAt ?? new Date())
                : null,
              isRestDay: day.isRestDay,
              notesJson: day.notesJson || "{}",
            };
            await tx.scheduleDay.upsert({
              where: {
                scheduleId_dateKey: { scheduleId: id, dateKey: day.dateKey },
              },
              create: { ...data, scheduleId: id, dateKey: day.dateKey },
              update: data,
            });
          }
          await tx.studySchedule.update({
            where: { id },
            data: {
              hoursPerDay: b.hoursPerDay,
              endDate: preview.endDate,
              planMode: schedule.planMode,
              profileJson: JSON.stringify({
                ...readJson(schedule.profileJson, {}),
                version: Math.max(
                  4,
                  readJson<{ version?: number }>(schedule.profileJson, {})
                    .version || 0,
                ),
                unallocatedActivities: preview.unallocatedActivities,
                hoursPerDay: b.hoursPerDay,
                selectedWeekdays,
                weeklyRhythm: selectedWeekdays.length,
                requiredHoursPerDay: b.hoursPerDay,
                scheduledHoursPerDay: b.hoursPerDay,
              }),
              summaryJson: JSON.stringify({
                ...readJson(schedule.summaryJson, {}),
                warning: null,
                requiredHoursPerDay: b.hoursPerDay,
                scheduledHoursPerDay: b.hoursPerDay,
                actualEndDate: preview.days.filter((d) => !d.isRestDay).at(-1)
                  ?.dateKey,
                uncoveredMinutes:
                  preview.uncoveredMinutes +
                  Math.max(
                    0,
                    Number(
                      readJson<Record<string, unknown>>(
                        schedule.summaryJson,
                        {},
                      ).uncoveredMinutes || 0,
                    ) -
                      (
                        readJson<{
                          unallocatedActivities?: import("@/lib/schedule/planner").Activity[];
                        }>(schedule.profileJson, {}).unallocatedActivities || []
                      ).reduce((n, a) => n + a.minutes, 0),
                  ),
                scheduledMinutes: preview.days.reduce(
                  (n, d) => n + d.totalMinutes,
                  0,
                ),
              }),
            },
          });
        }
        return {
          token,
          oldEndDate: schedule.endDate,
          endDate: preview.endDate,
          movedActivities: preview.movedActivities,
          movedMinutes: preview.movedMinutes,
          affectedSessions: preview.affectedSessions,
          remainingMinutes: preview.remainingMinutes,
          uncoveredMinutes: preview.uncoveredMinutes,
        };
      },
      { timeout: 30000 },
    );
    if ("stale" in result)
      return Response.json(
        {
          error:
            "Le programme a changé. Affichez un nouvel aperçu avant d’appliquer.",
        },
        { status: 409 },
      );
    if (b.mode === "apply") await refreshStudyStreak(b.today);
    return Response.json(result);
  } catch (error) {
    return failure(error);
  }
}
