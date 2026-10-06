import { generateScheduleContent, scheduleContentSchema } from "@/lib/ai/schedule-content";
import { plannerPreview } from "@/lib/schedule/planner";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { parseJson } from "@/lib/schemas";
import {
  schedulePrompt,
  estimateHours,
  calculateTimeline,
} from "@/lib/ai/schedule-prompt";
import { generateFullCurriculum } from "@/lib/ai/curriculum-generator";

const cefr = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);

const sublevelEnum = z.enum(["start", "mid", "full"]);
const priorityEnum = z.enum([
  "oral",
  "listening",
  "writing",
  "grammar",
  "vocabulary",
  "balanced",
]);

export async function POST(req: Request) {
  try {
    const b = z
      .object({
        track: z.enum(["learning", "exam"]),
        currentLevel: cefr,
        currentSubLevel: sublevelEnum.optional().default("mid"),
        targetLevel: cefr,
        targetSubLevel: sublevelEnum.optional().default("full"),
        planMode: z.enum(["goal", "pace"]),
        hoursPerDay: z.number().positive().optional(),
        startDate: z.string(),
        endDate: z.string().optional(),
        examType: z.string().optional(),
        priorityFocus: priorityEnum.optional().default("balanced"),
        weeklyRhythm: z.number().int().min(1).max(7).optional().default(6),
        selectedWeekdays: z
          .array(z.number().int().min(1).max(7))
          .min(1)
          .max(7)
          .optional(),
        thematicFocus: z.array(z.string()).optional().default([]),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(500000).optional(),
      })
      .parse(await jsonBody(req));

    const totalHours = estimateHours(
      b.currentLevel,
      b.targetLevel,
      b.currentSubLevel,
      b.targetSubLevel,
    );
    const timeline = plannerPreview({ ...b, hoursPerDay: b.hoursPerDay ?? 2 });
    b.weeklyRhythm = timeline.selectedWeekdays.length;
    const {
      calendarDays: totalDays,
      requiredHoursPerDay: effectiveHoursPerDay,
    } = timeline;
    const endDate =
      b.planMode === "goal" ? timeline.endDate : timeline.actualEndDate!;

    const prompt = schedulePrompt({
      track: b.track,
      currentLevel: b.currentLevel,
      currentSubLevel: b.currentSubLevel,
      targetLevel: b.targetLevel,
      targetSubLevel: b.targetSubLevel,
      hoursPerDay: effectiveHoursPerDay,
      startDate: b.startDate,
      endDate,
      totalDays,
      examType: b.examType,
      priorityFocus: b.priorityFocus,
      weeklyRhythm: b.weeklyRhythm,
      thematicFocus: b.thematicFocus,
    });

    if (b.provider === "manual" && !b.response) {
      return Response.json({ prompt });
    }

    const data = b.response ? parseJson(b.response) : await generateScheduleContent(b.provider, prompt, Math.ceil(totalDays / 7));

    if (b.response) scheduleContentSchema.parse(data);

    data.summary = {
      ...data.summary,
      totalHours,
      estimatedHours: totalHours,
      estimatedWeeks: Math.ceil(totalDays / 7),
      requiredHoursPerDay: effectiveHoursPerDay,
      scheduledHoursPerDay: timeline.scheduledHoursPerDay,
      warning: timeline.warning,
      estimatedEndDate: timeline.endDate,
      actualEndDate: timeline.actualEndDate,
      scheduledMinutes: timeline.scheduledMinutes,
      uncoveredMinutes: timeline.uncoveredMinutes,
    };

    const schedule = await db.$transaction(async (tx) => {
      await tx.studySchedule.updateMany({
        where: { active: true },
        data: { active: false },
      });
      const created = await tx.studySchedule.create({
        data: {
          title: data.title || `${b.currentLevel} → ${b.targetLevel}`,
          track: b.track,
          currentLevel: b.currentLevel,
          targetLevel: b.targetLevel,
          planMode: b.planMode,
          hoursPerDay: effectiveHoursPerDay,
          startDate: b.startDate,
          endDate,
          examType: b.examType || null,
          profileJson: JSON.stringify({
            version: 3,
            aiDays: Array.isArray(data.days) ? data.days : [],
            aiCurriculum: Array.isArray(data.curriculum) ? data.curriculum : [],
            selectedWeekdays: timeline.selectedWeekdays,
            requiredHoursPerDay: effectiveHoursPerDay,
            scheduledHoursPerDay: timeline.scheduledHoursPerDay,
            benchmarkHours: totalHours,
            track: b.track,
            currentLevel: b.currentLevel,
            currentSubLevel: b.currentSubLevel,
            targetLevel: b.targetLevel,
            targetSubLevel: b.targetSubLevel,
            hoursPerDay: effectiveHoursPerDay,
            examType: b.examType,
            priorityFocus: b.priorityFocus,
            weeklyRhythm: b.weeklyRhythm,
            thematicFocus: b.thematicFocus,
          }),
          summaryJson: JSON.stringify(data.summary || {}),
          active: true,
        },
      });

      const daysToInsert = generateFullCurriculum({
        track: b.track,
        currentLevel: b.currentLevel,
        currentSubLevel: b.currentSubLevel,
        targetLevel: b.targetLevel,
        targetSubLevel: b.targetSubLevel,
        hoursPerDay: effectiveHoursPerDay,
        startDate: b.startDate,
        totalDays,
        examType: b.examType,
        selectedWeekdays: timeline.selectedWeekdays,
        sessionMinutes: Object.fromEntries(
          timeline.sessions.map((s) => [s.dateKey, s.minutes]),
        ),
        aiDays: Array.isArray(data.days) ? data.days : [],
        aiCurriculum: Array.isArray(data.curriculum) ? data.curriculum : [],
        priorityFocus: b.priorityFocus,
        weeklyRhythm: b.weeklyRhythm,
        thematicFocus: b.thematicFocus,
      }).map((d) => ({
        ...d,
        scheduleId: created.id,
      }));

      await tx.scheduleDay.createMany({
        data: daysToInsert,
      });

      return created;
    });

    return Response.json({
      id: schedule.id,
      title: schedule.title,
      summary: data.summary,
      daysCount: totalDays,
    });
  } catch (e) {
    return failure(e);
  }
}
