// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import type { GeneratedScheduleDay } from "@/lib/ai/curriculum-generator";
import type { Provider } from "@/lib/ai/client";
import type { CurriculumConfig } from "@/lib/ai/curriculum-generator";
import { generateValidatedBatch, type GenerationMeta } from "@/lib/schedule/generation";
import { readJson, type Activity } from "@/lib/schedule/planner";

/**
 * One-off refresh of the missions of upcoming days, written while the plan still used a fixed
 * list of four or five missions per theme. It rewrites only days that are in the future and were
 * never opened: each day gets its own mission and the wording that names it. Dates, skills,
 * minutes, words, grammar, stages and every opened or completed day stay exactly as they are.
 */
export type MissionChange = {
  date: string;
  before: { topic: string; titles: string[] };
  after: { topic: string; setting?: string; titles: string[] };
};

const REFRESH_DAYS_PER_CALL = 3;
const REFRESH_TRIES = 3;

type Generate = (provider: Provider, prompt: string) => Promise<string>;

export async function refreshDayMissions(input: {
  scheduleId: string;
  provider: Provider;
  today: string;
  apply: boolean;
  generateBatch?: Generate;
  onProgress?: (done: number, total: number) => void;
}) {
  const schedule = await db.studySchedule.findUniqueOrThrow({
    where: { id: input.scheduleId },
    include: { days: { orderBy: { dateKey: "asc" } } },
  });
  const opened = new Set(
    (
      await db.scheduledActivityAttempt.findMany({
        where: { scheduleId: schedule.id },
        select: { activityId: true },
      })
    ).map((row) => row.activityId),
  );
  const original = new Map(schedule.days.map((d) => [d.dateKey, d.activitiesJson]));
  const refreshable = (d: (typeof schedule.days)[number]) => {
    const activities = readJson<Activity[]>(d.activitiesJson, []);
    return (
      d.dateKey > input.today &&
      !d.isRestDay &&
      !d.completed &&
      activities.some((a) => a.brief?.mission) &&
      !activities.some((a) => a.checked || opened.has(a.id))
    );
  };
  const targets = schedule.days.filter(refreshable).map((d) => d.dateKey);
  if (!targets.length) return { changes: [] as MissionChange[], applied: false };
  let days: GeneratedScheduleDay[] = schedule.days.map((d) => ({
    dateKey: d.dateKey,
    weekNumber: d.weekNumber,
    dayLabel: d.dayLabel,
    totalMinutes: d.totalMinutes,
    activitiesJson: d.activitiesJson,
    themeLabel: d.themeLabel,
    isRestDay: d.isRestDay,
  })) as GeneratedScheduleDay[];
  const preservedDates = days.map((d) => d.dateKey).filter((date) => !targets.includes(date));
  const meta: GenerationMeta = {
    version: 4,
    config: {
      track: schedule.track,
      examType: schedule.examType || undefined,
      currentLevel: schedule.currentLevel,
      targetLevel: schedule.targetLevel,
      totalDays: days.length,
    } as unknown as CurriculumConfig,
    title: schedule.title,
    summary: {},
    profile: {},
    scheduleId: schedule.id,
    cursor: 0,
    today: input.today,
    preservedDates,
  };
  // Three days per call: a longer batch is too long for some providers to return whole.
  for (let start = 0; start < targets.length; start += REFRESH_DAYS_PER_CALL) {
    const chunk = targets.slice(start, start + REFRESH_DAYS_PER_CALL);
    const preserved = days.map((d) => d.dateKey).filter((date) => !chunk.includes(date));
    const cursor = days.findIndex((d) => d.dateKey === chunk[0]);
    // A batch that fails its checks writes nothing, so it is safe to ask again.
    for (let attempt = 1; ; attempt++) {
      try {
        days = await generateValidatedBatch(
          { ...meta, cursor, preservedDates: preserved },
          days,
          input.provider,
          undefined,
          input.generateBatch,
        );
        break;
      } catch (error) {
        if (attempt >= REFRESH_TRIES) throw error;
      }
    }
    input.onProgress?.(Math.min(start + REFRESH_DAYS_PER_CALL, targets.length), targets.length);
  }
  // The words and structures of each slot belong to the progression: keep them as they were.
  days = days.map((d) => {
    if (!targets.includes(d.dateKey)) return d;
    const before = readJson<Activity[]>(original.get(d.dateKey)!, []);
    return {
      ...d,
      activitiesJson: JSON.stringify(
        readJson<Activity[]>(d.activitiesJson, []).map((a) => {
          const old = before.find((b) => b.id === a.id);
          return old ? { ...a, focusItems: old.focusItems } : a;
        }),
      ),
    };
  });
  const changes: MissionChange[] = targets.map((date) => {
    const before = readJson<Activity[]>(original.get(date)!, []);
    const after = readJson<Activity[]>(days.find((d) => d.dateKey === date)!.activitiesJson, []);
    const mission = (list: Activity[]) => list.find((a) => a.brief?.mission)?.brief?.mission;
    return {
      date,
      before: { topic: mission(before)?.topic || "", titles: before.map((a) => a.title) },
      after: { topic: mission(after)?.topic || "", setting: mission(after)?.setting, titles: after.map((a) => a.title) },
    };
  });
  if (!input.apply) return { changes, applied: false };
  await db.$transaction(async (tx) => {
    for (const date of targets) {
      const next = days.find((d) => d.dateKey === date)!.activitiesJson;
      // A day opened or edited meanwhile is left alone.
      const { count } = await tx.scheduleDay.updateMany({
        where: { scheduleId: schedule.id, dateKey: date, activitiesJson: original.get(date)! },
        data: { activitiesJson: next },
      });
      if (!count) throw new Error(`Le jour ${date} a changé pendant le renouvellement. Rien n’a été modifié.`);
    }
  });
  return { changes, applied: true };
}
