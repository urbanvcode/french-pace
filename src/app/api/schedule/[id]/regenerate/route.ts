import { withAIQueue } from "@/lib/ai/request-queue";
import { randomUUID } from "node:crypto";
import { providers } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { z } from "zod";
import { generateFullCurriculum } from "@/lib/ai/curriculum-generator";
import {
  activitiesFor,
  dateOrdinal,
  inferWeekdays,
  localDate,
  readJson,
} from "@/lib/schedule/planner";
import {
  advanceGeneration,
  createGeneration,
  scheduleSnapshot,
  type GenerationMeta,
} from "@/lib/schedule/generation";
export const maxDuration = 300;
async function queuedPOST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const b = z
      .object({
        mode: z.enum(["preview", "apply"]).default("preview"),
        provider: z.enum(providers).default("manual"),
        fromWeek: z.number().int().positive().default(1),
        draftId: z.string().optional(),
        token: z.string().optional(),
        response: z.string().max(500000).optional(),
      })
      .parse(await jsonBody(req));
    const schedule = await db.studySchedule.findUnique({
      where: { id },
      include: { days: { orderBy: { dateKey: "asc" } } },
    });
    if (!schedule)
      return Response.json(
        { error: "Programme introuvable." },
        { status: 404 },
      );
    const today = localDate();
    if (b.mode === "apply") {
      const draft = b.draftId
        ? await db.practiceSession.findUnique({ where: { id: b.draftId } })
        : null;
      if (!draft || draft.kind !== "schedule_plan_draft")
        throw new Error("Aperçu introuvable.");
      const meta: GenerationMeta = JSON.parse(draft.metaJson!);
      if (meta.scheduleId !== id || meta.cursor < meta.config.totalDays)
        throw new Error("Aperçu incomplet.");
      if (
        b.token !== meta.snapshot ||
        meta.today !== today ||
        scheduleSnapshot(schedule) !== meta.snapshot
      )
        return Response.json(
          { error: "Le programme a changé. Préparez un nouvel aperçu." },
          { status: 409 },
        );
      const days = JSON.parse(draft.questionsJson);
      const updatedDays = await db.$transaction(async (tx) => {
        const current = await tx.studySchedule.findUnique({
          where: { id },
          include: { days: { orderBy: { dateKey: "asc" } } },
        });
        if (scheduleSnapshot(current) !== meta.snapshot)
          throw new Error("Le programme a changé. Préparez un nouvel aperçu.");
        let changed = 0;
        for (const day of days) {
          if (meta.preservedDates.includes(day.dateKey)) continue;
          await tx.scheduleDay.update({
            where: {
              scheduleId_dateKey: { scheduleId: id, dateKey: day.dateKey },
            },
            data: {
              activitiesJson: day.activitiesJson,
              totalMinutes: day.totalMinutes,
              themeLabel: day.themeLabel,
              isRestDay: day.isRestDay,
              completed: false,
              completedAt: null,
            },
          });
          changed++;
        }
        await tx.studySchedule.update({
          where: { id },
          data: {
            profileJson: JSON.stringify(meta.profile),
            summaryJson: JSON.stringify(meta.summary),
          },
        });
        await tx.practiceSession.delete({ where: { id: draft.id } });
        return changed;
      });
      return Response.json({ ok: true, updatedDays });
    }
    let draftId = b.draftId;
    if (!draftId) {
      const profile = readJson<Record<string, any>>(schedule.profileJson, {});
      const preservedDates = schedule.days
        .filter(
          (d) =>
            d.dateKey < today ||
            d.completed ||
            d.weekNumber < b.fromWeek ||
            d.isRestDay,
        )
        .map((d) => d.dateKey);
      if (preservedDates.length === schedule.days.length)
        return Response.json({
          ready: true,
          updatedDays: 0,
          activities: [],
          unchanged: true,
        });
      const config = {
        track: schedule.track as "learning" | "exam",
        currentLevel: schedule.currentLevel,
        targetLevel: schedule.targetLevel,
        currentSubLevel: profile.currentSubLevel,
        targetSubLevel: profile.targetSubLevel,
        hoursPerDay: schedule.hoursPerDay,
        startDate: schedule.startDate,
        totalDays:
          dateOrdinal(schedule.days.at(-1)!.dateKey) -
          dateOrdinal(schedule.startDate) +
          1,
        selectedWeekdays: inferWeekdays(schedule.profileJson, schedule.days),
        examType: schedule.examType || undefined,
        priorityFocus: profile.priorityFocus,
        thematicFocus: profile.thematicFocus,
        preservedDays: schedule.days,
        lockedDates: preservedDates,
        idPrefix: `v4-${randomUUID()}`,
        sessionMinutes: Object.fromEntries(
          schedule.days
            .filter((d) => !d.isRestDay)
            .map((d) => [d.dateKey, d.totalMinutes]),
        ),
      };
      const days = generateFullCurriculum(config).map((d) =>
        preservedDates.includes(d.dateKey)
          ? {
              ...d,
              ...schedule.days.find(
                (original) => original.dateKey === d.dateKey,
              )!,
            }
          : d,
      );
      const { aiDays, aiCurriculum, ...savedProfile } = profile;
      const meta: GenerationMeta = {
        version: 4,
        config,
        title: schedule.title,
        summary: { ...readJson(schedule.summaryJson, {}), generatorVersion: 4 },
        profile: {
          ...savedProfile,
          version: 4,
          selectedWeekdays: config.selectedWeekdays,
          weeklyRhythm: config.selectedWeekdays.length,
        },
        scheduleId: id,
        snapshot: scheduleSnapshot(schedule),
        cursor: 0,
        today,
        preservedDates,
      };
      draftId = (await createGeneration(meta, days)).id;
    }
    const draft = await db.practiceSession.findUnique({
      where: { id: draftId },
    });
    const initialMeta: GenerationMeta | null = draft?.metaJson
      ? JSON.parse(draft.metaJson)
      : null;
    if (initialMeta?.scheduleId !== id) throw new Error("Aperçu incompatible.");
    if (
      initialMeta.snapshot !== scheduleSnapshot(schedule) ||
      initialMeta.today !== today
    )
      return Response.json(
        { error: "Le programme a changé. Préparez un nouvel aperçu." },
        { status: 409 },
      );
    const result = await advanceGeneration(draftId, b.provider, b.response);
    if (!result.ready)
      return Response.json({
        draftId,
        prompt: result.prompt,
        completedWeeks: result.completedWeeks,
        totalWeeks: result.totalWeeks,
        completedDays: result.completedDays,
        totalDays: result.totalDays,
      });
    const changed = result.days!.filter(
      (d) => !result.meta!.preservedDates.includes(d.dateKey),
    );
    return Response.json({
      ready: true,
      draftId,
      token: result.meta!.snapshot,
      updatedDays: changed.length,
      activities: changed.flatMap((d) =>
        activitiesFor({ ...d, completed: false })
          .filter((a) => !a.checked)
          .map((a) => ({ dateKey: d.dateKey, ...a })),
      ),
    });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Programme d’apprentissage", queuedPOST);
