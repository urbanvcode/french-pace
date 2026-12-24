// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { turnDeadline } from "@/lib/ai/client";
import type { CurriculumConfig } from "@/lib/ai/curriculum-generator";
import { db } from "@/lib/db";
import { isWritten, planWrittenDays, storyOf, WRITTEN_AHEAD, type DaysWishes } from "@/lib/schedule/plan-days";
import { auditProgramme } from "@/lib/schedule/engine";
import { addDays, dateOrdinal, inferWeekdays, readJson, type Activity } from "@/lib/schedule/planner";
import { writeScript } from "./script-writer";

const TOTAL_MS = 16 * 60_000, TURN_MS = 9 * 60_000;
/** The days are written by Astra, or by Luna when it can't. */
export const daysCall = () => {
  const total = turnDeadline(TOTAL_MS);
  return (prompt: string) => writeScript("plan", prompt, { deadlines: [total, turnDeadline(TURN_MS)] });
};

/** What the learner finished in every other programme, oldest first, and the words they saved. */
export async function learningBefore(scheduleId?: string): Promise<Pick<CurriculumConfig, "earlier" | "knownWords">> {
  const [days, saved] = await Promise.all([
    db.scheduleDay.findMany({ where: scheduleId ? { scheduleId: { not: scheduleId } } : {}, orderBy: { dateKey: "asc" }, select: { dateKey: true, activitiesJson: true } }),
    db.vocabularyItem.findMany({ where: { saved: true }, select: { french: true } }),
  ]);
  return {
    earlier: days.flatMap(({ dateKey, activitiesJson }) => {
      const activities = readJson<Activity[]>(activitiesJson, []).filter(({ checked }) => checked);
      return activities.length ? [{ dateKey, activities }] : [];
    }),
    knownWords: saved.map(({ french }) => french),
  };
}

type Programme = NonNullable<Awaited<ReturnType<typeof programmeWithDays>>>;
export const programmeWithDays = (id: string) => db.studySchedule.findUnique({ where: { id }, include: { days: { orderBy: { dateKey: "asc" } } } });

/** A saved programme as the engine reads it: same dates, same minutes; what is before `from`, done or already written stays. */
export async function programmeConfig(schedule: Programme, from: string, rewrite = false): Promise<CurriculumConfig> {
  const profile = readJson<Record<string, never>>(schedule.profileJson, {});
  const prepared = new Set((await db.scheduledActivityAttempt.findMany({ where: { scheduleId: schedule.id }, select: { activityId: true } })).map(({ activityId }) => activityId));
  const begun = new Set(schedule.days.filter((day) => isWritten(day.activitiesJson) && readJson<Activity[]>(day.activitiesJson, []).some(({ id, checked }) => checked || prepared.has(id))).map(({ dateKey }) => dateKey));
  const kept = schedule.days.filter((day) => day.dateKey < from || day.completed || day.isRestDay || (!rewrite && begun.has(day.dateKey)));
  // Written but not begun: the same day, laid out again with what comes before it, so reviews never double up.
  const stories = rewrite ? {} : Object.fromEntries(schedule.days.flatMap((day) => { const story = kept.includes(day) ? null : storyOf(day.dateKey, day.activitiesJson); return story ? [[day.dateKey, story]] : []; }));
  const last = schedule.days.at(-1)?.dateKey ?? schedule.endDate;
  return {
    track: schedule.track as "learning" | "exam",
    currentLevel: schedule.currentLevel,
    targetLevel: schedule.targetLevel,
    currentSubLevel: profile.currentSubLevel,
    targetSubLevel: profile.targetSubLevel,
    examType: schedule.examType || undefined,
    priorityFocus: profile.priorityFocus,
    thematicFocus: profile.thematicFocus,
    hoursPerDay: schedule.hoursPerDay,
    startDate: schedule.startDate,
    totalDays: dateOrdinal(last) - dateOrdinal(schedule.startDate) + 1,
    selectedWeekdays: inferWeekdays(schedule.profileJson, schedule.days),
    preservedDays: schedule.days,
    stories,
    lockedDates: kept.map(({ dateKey }) => dateKey),
    idPrefix: `v5-${randomUUID()}`,
    sessionMinutes: Object.fromEntries(schedule.days.filter((day) => !day.isRestDay).map((day) => [day.dateKey, day.totalMinutes])),
    creditedMinutes: Number(profile.creditedMinutes) || 0,
    ...(await learningBefore(schedule.id)),
  };
}

export const wishesOf = (profileJson: string): DaysWishes => {
  const { subjects, thematicFocus, avoid, situations } = readJson<DaysWishes & { thematicFocus?: string[] }>(profileJson, {});
  return { subjects: subjects?.length ? subjects : thematicFocus, avoid, situations };
};

/**
 * Writes the coming days of a programme, in place: the same programme, dates and minutes. Nothing done, past or
 * under way is touched, and a day changed meanwhile keeps the learner's version.
 */
export async function writeProgrammeDays(id: string, options: { from: string; days?: number; rewrite?: boolean; wish?: string }) {
  const schedule = await programmeWithDays(id);
  if (!schedule) throw new Error("Programme introuvable.");
  const config = await programmeConfig(schedule, options.from, options.rewrite);
  const { days, written, faults } = await planWrittenDays({ config, from: options.from, days: options.days ?? WRITTEN_AHEAD, learner: { ...wishesOf(schedule.profileJson), ...(options.wish ? { wish: options.wish } : {}) }, call: daysCall() });
  const locked = new Set(config.lockedDates);
  // Nothing is saved unless the whole programme holds together: reviews after what they review, minutes, no repeats.
  if (written.length) auditProgramme(days, true, { ids: new Map((config.earlier ?? []).flatMap(({ dateKey, activities }) => activities.map(({ id: activity }) => [activity, dateKey] as const))), concepts: new Set() });
  let updated = 0;
  if (written.length)
    await db.$transaction(async (tx) => {
      for (const day of days) {
        const old = schedule.days.find(({ dateKey }) => dateKey === day.dateKey);
        if (!old || locked.has(day.dateKey)) continue;
        // Done, moved or edited while the days were being written: that version wins.
        const { count } = await tx.scheduleDay.updateMany({ where: { id: old.id, activitiesJson: old.activitiesJson, completed: false }, data: { activitiesJson: day.activitiesJson, totalMinutes: day.totalMinutes, themeLabel: day.themeLabel } });
        updated += count;
      }
    });
  return { written, faults, updated, until: addDays(options.from, options.days ?? WRITTEN_AHEAD) };
}
