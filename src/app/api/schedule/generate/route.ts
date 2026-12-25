// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { providers } from "@/lib/ai/client";
import {
  localDate,
  plannerPreview,
  readJson,
  validatedMinutes,
} from "@/lib/schedule/planner";
import { firstWeekOf } from "@/lib/schedule/first-week";
import { generateFullCurriculum } from "@/lib/ai/curriculum-generator";
import {
  advanceGeneration,
  changePreparedDay,
  createGeneration,
  type GenerationMeta,
} from "@/lib/schedule/generation";

export const maxDuration = 300;
const input = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  track: z.enum(["learning", "exam"]),
  currentLevel: z.enum(["A1", "A2", "B1", "B2"]),
  targetLevel: z.enum(["A2", "B1", "B2", "C1"]),
  currentSubLevel: z.enum(["start", "mid", "full"]).default("mid"),
  targetSubLevel: z.enum(["start", "mid", "full"]).default("full"),
  planMode: z.enum(["pace", "goal", "open"]),
  hoursPerDay: z.number().min(0.5).optional(),
  startDate: z.string(),
  endDate: z.string().optional(),
  examType: z.enum(["tcf", "tef", "delf_b1", "delf_b2"]).optional(),
  priorityFocus: z
    .enum(["oral", "listening", "reading", "writing", "grammar", "vocabulary", "balanced"])
    .default("balanced"),
  weeklyRhythm: z.number().int().min(1).max(7).default(6),
  selectedWeekdays: z
    .array(z.number().int().min(1).max(7))
    .min(1)
    .max(7)
    .optional(),
  thematicFocus: z.array(z.string().trim().min(1).max(100)).max(20).default([]),
  /** What the days are written for: subjects they like, those to leave out, and their life in their own words. */
  subjects: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  avoid: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  situations: z.string().trim().max(600).default(""),
  /** The programme this one replaces (recalculate) or follows (next level). */
  fromScheduleId: z.string().optional(),
  /** Count the earlier programme's validated hours toward this one's volume. */
  creditValidated: z.boolean().default(false),
  catchUp: z.boolean().default(false),
  slideMissed: z.boolean().default(false),
});

/**
 * What an earlier programme hands on: its validated minutes, the credit it already carried
 * (so recalculating twice never loses hours) and the minutes validated across its whole line.
 */
async function lineageOf(id: string) {
  const from = await db.studySchedule.findUnique({
    where: { id },
    include: { days: true },
  });
  if (!from) throw new Error("Le programme d’origine est introuvable.");
  const profile = readJson<Record<string, unknown>>(from.profileJson, {});
  const validated = from.days.reduce((n, d) => n + validatedMinutes(d), 0);
  return {
    id: from.id,
    title: from.title,
    targetLevel: from.targetLevel,
    validated,
    credited: Number(profile.creditedMinutes) || 0,
    lineage: (Number(profile.lineageMinutes) || 0) + validated,
  };
}
async function queuedPOST(req: Request) {
  try {
    const raw = await jsonBody(req);
    const exchange = z
      .object({
        draftId: z.string().optional(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(500000).optional(),
        /** The programme is prepared, and waits to be read before it is kept. */
        hold: z.boolean().default(false),
        /** One of the first days to write again. */
        change: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional(),
      })
      .parse(raw);
    let draftId = exchange.draftId;
    if (!draftId) {
      const b = input.parse(raw);
      const from = b.fromScheduleId ? await lineageOf(b.fromScheduleId) : null;
      // Only a recalculation of the same stretch counts earlier hours toward the volume.
      const sameStretch = !!from && from.targetLevel === b.targetLevel;
      const creditedMinutes =
        from && b.creditValidated && sameStretch ? from.credited + from.validated : 0;
      const timeline = plannerPreview({
        ...b,
        hoursPerDay: b.hoursPerDay ?? 2,
        creditedMinutes,
      });
      const endDate =
        b.planMode === "goal" ? timeline.endDate : timeline.actualEndDate!;
      const config = {
        ...b,
        idPrefix: `v5-${randomUUID()}`,
        hoursPerDay: timeline.requiredHoursPerDay,
        totalDays: timeline.calendarDays,
        selectedWeekdays: timeline.selectedWeekdays,
        weeklyRhythm: timeline.selectedWeekdays.length,
        sessionMinutes: Object.fromEntries(
          timeline.sessions.map((s) => [s.dateKey, s.minutes]),
        ),
      };
      const lineage = {
        creditedMinutes: timeline.creditedMinutes,
        catchUpWeekday: timeline.catchUpWeekday,
        slideMissed: b.slideMissed,
        openEnded: b.planMode === "open",
        ...(from
          ? {
              recalculatedFrom: sameStretch ? { id: from.id, title: from.title } : undefined,
              continuesFrom: sameStretch ? undefined : { id: from.id, title: from.title },
              lineageMinutes: from.lineage,
            }
          : {}),
      };
      const meta: GenerationMeta = {
        version: 4,
        config,
        title:
          b.title ||
          `${b.track === "exam" ? "Objectif " + (b.examType || "tcf").toUpperCase() : "Programme de français"} ${b.currentLevel} → ${b.targetLevel}`,
        summary: {
          totalHours: timeline.totalHours,
          benchmarkHours: timeline.benchmarkHours,
          creditedMinutes: timeline.creditedMinutes,
          requiredHoursPerDay: timeline.requiredHoursPerDay,
          scheduledHoursPerDay: timeline.scheduledHoursPerDay,
          warning: timeline.warning,
          actualEndDate: timeline.actualEndDate,
          estimatedEndDate: endDate,
          scheduledMinutes: timeline.scheduledMinutes,
          uncoveredMinutes: timeline.uncoveredMinutes,
        },
        profile: {
          ...b,
          version: 4,
          selectedWeekdays: timeline.selectedWeekdays,
          weeklyRhythm: timeline.selectedWeekdays.length,
          requiredHoursPerDay: timeline.requiredHoursPerDay,
          scheduledHoursPerDay: timeline.scheduledHoursPerDay,
          benchmarkHours: timeline.benchmarkHours,
          endDate,
          ...lineage,
        },
        cursor: 0,
        today: localDate(),
        preservedDates: [],
      };
      draftId = (await createGeneration(meta, generateFullCurriculum(config)))
        .id;
    }
    if (exchange.draftId && exchange.change) return Response.json({ draftId, ready: true, week: firstWeekOf(await changePreparedDay(draftId, exchange.change, exchange.provider)) });
    const result = await advanceGeneration(
      draftId,
      exchange.provider,
      exchange.response,
    );
    if (!result.ready)
      return Response.json({
        draftId,
        prompt: result.prompt,
        completedWeeks: result.completedWeeks,
        totalWeeks: result.totalWeeks,
        completedDays: result.completedDays,
        totalDays: result.totalDays,
      });
    const { meta, days } = result;
    if (!meta || !days || meta.scheduleId)
      throw new Error("Génération incompatible.");
    if (exchange.hold) return Response.json({ draftId, ready: true, week: firstWeekOf(days), completedDays: result.completedDays, totalDays: result.totalDays });
    const created = await db.$transaction(async (tx) => {
      const consumed = await tx.practiceSession.deleteMany({
        where: {
          id: draftId,
          kind: "schedule_plan_draft",
          metaJson: JSON.stringify(meta),
        },
      });
      if (!consumed.count)
        throw new Error("Ce programme a déjà été enregistré.");
      await tx.studySchedule.updateMany({
        where: { active: true },
        data: { active: false },
      });
      const c = meta.config;
      const schedule = await tx.studySchedule.create({
        data: {
          title: meta.title,
          track: c.track,
          currentLevel: c.currentLevel,
          targetLevel: c.targetLevel,
          planMode: String(meta.profile.planMode),
          hoursPerDay: c.hoursPerDay,
          startDate: c.startDate,
          endDate: String(meta.profile.endDate),
          examType: c.examType || null,
          profileJson: JSON.stringify(meta.profile),
          summaryJson: JSON.stringify(meta.summary),
          active: true,
        },
      });
      await tx.scheduleDay.createMany({
        data: days.map((d) => ({ ...d, scheduleId: schedule.id })),
      });
      return schedule;
    });
    return Response.json({
      id: created.id,
      title: created.title,
      summary: meta.summary,
      daysCount: days.length,
    });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Programme d’apprentissage", queuedPOST);
