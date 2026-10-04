import { generateScheduleContent } from "@/lib/ai/schedule-content";
import { generate, providers } from "@/lib/ai/client";
import { parseJson } from "@/lib/schemas";
import { overloadWarning, schedulePrompt } from "@/lib/ai/schedule-prompt";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { z } from "zod";
import { generateFullCurriculum } from "@/lib/ai/curriculum-generator";
import { inferWeekdays, localDate } from "@/lib/schedule/planner";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const b = z
      .object({
        hoursPerDay: z.number().positive().max(12).optional(),
        provider: z.enum(providers).default("manual"),
        fromWeek: z.number().int().positive().default(1),
      })
      .parse(await jsonBody(req));

    const schedule = await db.studySchedule.findUnique({
      where: { id },
      include: { days: { orderBy: { dateKey: "asc" } } },
    });
    if (!schedule) return Response.json({ error: "Not found" }, { status: 404 });

    const effectiveHours = b.hoursPerDay ?? schedule.hoursPerDay;
    const today = localDate();
    // Keep completed work, history and earlier weeks. Regeneration only changes
    // unfinished sessions from today onward.
    const preservedDays = schedule.days.filter(
      (d) => d.completed || JSON.parse(d.activitiesJson || "[]").some((activity: { checked?: boolean }) => activity.checked) || d.weekNumber < b.fromWeek || d.dateKey < today,
    );
    const preservedDates = new Set(preservedDays.map((d) => d.dateKey));
    const notesByDate = new Map(schedule.days.map((d) => [d.dateKey, d.notesJson]));

    // Generate fresh days for the whole curriculum
    const totalDays = schedule.days.length;
    const profile = JSON.parse(schedule.profileJson || "{}");
    const selectedDays = inferWeekdays(schedule.profileJson, schedule.days);
    if (b.provider !== "manual") {
      const prompt = schedulePrompt({ track: schedule.track as "learning" | "exam", currentLevel: schedule.currentLevel, targetLevel: schedule.targetLevel, hoursPerDay: Math.min(3.5, effectiveHours), startDate: schedule.startDate, endDate: schedule.endDate, totalDays, examType: schedule.examType || undefined, priorityFocus: profile.priorityFocus, weeklyRhythm: selectedDays.length, thematicFocus: profile.thematicFocus });
      const result = await generateScheduleContent(b.provider, prompt, Math.ceil(totalDays / 7));
      if (!Array.isArray(result.days) || !result.days.length) throw new Error("L’IA n’a pas renvoyé de séances détaillées. Réessayez.");
      profile.aiDays = result.days;
      profile.aiCurriculum = Array.isArray(result.curriculum) ? result.curriculum : [];
      profile.version = 3;
    }

    const freshDays = generateFullCurriculum({
      track: schedule.track as "learning" | "exam",
      currentLevel: schedule.currentLevel,
      targetLevel: schedule.targetLevel,
      hoursPerDay: effectiveHours,
      startDate: schedule.startDate,
      totalDays,
      weeklyRhythm: profile.weeklyRhythm || 6,
      selectedWeekdays: selectedDays,
      examType: schedule.examType || undefined,
      priorityFocus: profile.priorityFocus,
      thematicFocus: profile.thematicFocus,
      aiDays: Array.isArray(profile.aiDays) ? profile.aiDays : [],
      aiCurriculum: Array.isArray(profile.aiCurriculum) ? profile.aiCurriculum : [],
      sessionMinutes: Object.fromEntries(schedule.days.filter((day) => !day.isRestDay).map((day) => [day.dateKey, b.hoursPerDay ? Math.min(210, Math.round(effectiveHours * 60)) : day.totalMinutes])),
    });

    // Delete unpreserved days from fromWeek onwards
    // Insert replacement days
    const daysToInsert = freshDays
      .filter((d) => !preservedDates.has(d.dateKey))
      .map((d) => ({
        ...d,
        scheduleId: id,
        notesJson: notesByDate.get(d.dateKey) || "{}",
      }));

    await db.$transaction(async (tx) => {
      await tx.studySchedule.update({ where: { id }, data: { profileJson: JSON.stringify(profile) } });
      if (b.hoursPerDay) {
        await tx.studySchedule.update({
          where: { id },
          data: {
            hoursPerDay: effectiveHours,
            summaryJson: JSON.stringify({
              ...JSON.parse(schedule.summaryJson || "{}"),
              requiredHoursPerDay: effectiveHours,
              scheduledHoursPerDay: Math.min(3.5, effectiveHours),
              warning: overloadWarning(effectiveHours),
            }),
          },
        });
      }
      await tx.scheduleDay.deleteMany({
        where: {
          scheduleId: id,
          dateKey: { in: daysToInsert.map((day) => day.dateKey) },
          completed: false,
          weekNumber: { gte: b.fromWeek },
        },
      });
      if (daysToInsert.length > 0)
        await tx.scheduleDay.createMany({ data: daysToInsert });
    });

    return Response.json({ ok: true, updatedDays: daysToInsert.length });
  } catch (e) {
    return failure(e);
  }
}
