// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client-frenchprep-v4";
import { generateFullCurriculum } from "../src/lib/ai/curriculum-generator";
import {
  activitiesFor,
  dateOrdinal,
  inferWeekdays,
  readJson,
  type Activity,
} from "../src/lib/schedule/planner";

// Read-only preview of rebuilding a saved course's future days with the
// current planner, mirroring /api/schedule/[id]/regenerate. Nothing is written.
// Usage: tsx scripts/preview-course-repair.ts --database <absolute copy> --schedule <id> --today YYYY-MM-DD [--days 5]
async function main() {
  const args = process.argv.slice(2);
  const arg = (name: string) => args[args.indexOf(name) + 1];
  const database = arg("--database");
  if (!path.isAbsolute(database) || !fs.existsSync(database))
    throw new Error("Supply an existing absolute --database path (use a copy).");
  const db = new PrismaClient({
    datasources: { db: { url: `file:${database.replaceAll("\\", "/")}` } },
  });
  try {
    const schedule = await db.studySchedule.findUniqueOrThrow({
      where: { id: arg("--schedule") },
      include: { days: { orderBy: { dateKey: "asc" } } },
    });
    const today = arg("--today");
    const profile = readJson<Record<string, any>>(schedule.profileJson, {});
    const preservedDates = schedule.days
      .filter((d) => d.dateKey < today || d.completed || d.isRestDay)
      .map((d) => d.dateKey);
    const days = generateFullCurriculum({
      track: schedule.track as "learning" | "exam",
      currentLevel: schedule.currentLevel,
      targetLevel: schedule.targetLevel,
      currentSubLevel: profile.currentSubLevel,
      targetSubLevel: profile.targetSubLevel,
      hoursPerDay: schedule.hoursPerDay,
      startDate: schedule.startDate,
      totalDays:
        dateOrdinal(schedule.days.at(-1)!.dateKey) - dateOrdinal(schedule.startDate) + 1,
      selectedWeekdays: inferWeekdays(schedule.profileJson, schedule.days),
      examType: schedule.examType || undefined,
      priorityFocus: profile.priorityFocus,
      thematicFocus: profile.thematicFocus,
      preservedDays: schedule.days,
      lockedDates: preservedDates,
      idPrefix: "preview",
      sessionMinutes: Object.fromEntries(
        schedule.days.filter((d) => !d.isRestDay).map((d) => [d.dateKey, d.totalMinutes]),
      ),
    });
    const replaced = days.filter((d) => !preservedDates.includes(d.dateKey) && !d.isRestDay);
    const before = schedule.days.filter((d) => replaced.some((r) => r.dateKey === d.dateKey));
    const oldCount = before.reduce((n, d) => n + activitiesFor(d).length, 0);
    const newItems = replaced.flatMap((d) => JSON.parse(d.activitiesJson) as Activity[]);
    const keptChecked = newItems.filter((a) => a.checked).length;
    const attempts = await db.scheduledActivityAttempt.findMany({
      where: {
        scheduleId: schedule.id,
        activityId: { in: before.flatMap((d) => activitiesFor(d).map((a) => a.id)) },
      },
      select: { activityId: true, status: true },
    });
    const sample = replaced.slice(0, Number(arg("--days") || 5)).map((d) => ({
      date: d.dateKey,
      minutes: d.totalMinutes,
      activities: (JSON.parse(d.activitiesJson) as Activity[]).map((a) => ({
        minutes: a.minutes,
        skill: a.skill,
        role: a.brief?.dayRole || "kept",
        title: a.title,
        guidance: a.guidance,
      })),
    }));
    console.log(
      JSON.stringify(
        {
          schedule: schedule.title,
          today,
          preservedDays: preservedDates.length,
          replacedStudyDays: replaced.length,
          activitiesBefore: oldCount,
          activitiesAfter: newItems.length,
          checkedActivitiesKept: keptChecked,
          attemptsOnReplacedDays: attempts,
          sample,
        },
        null,
        2,
      ),
    );
  } finally {
    await db.$disconnect();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
