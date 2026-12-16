// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../db";
import { activitiesFor, dailyGoal } from "../schedule/planner";
import type { FreeContext } from "./free-french";

/** Today's theme, words and level from the active programme, for the day's pick. */
export async function freeContext(date: string): Promise<FreeContext> {
  const schedule = await db.studySchedule.findFirst({
    where: { active: true, track: { not: "on_demand" } },
    include: { days: { where: { dateKey: date } } },
  });
  const day = schedule?.days[0];
  if (!schedule || !day) return { theme: "", words: [], level: schedule ? `${schedule.currentLevel}→${schedule.targetLevel}` : "B1" };
  const goal = dailyGoal(day);
  const topic = activitiesFor(day).find((a) => a.brief?.mission)?.brief?.mission?.topic;
  return {
    theme: topic || (day.themeLabel || "").split("·").pop()?.trim() || "",
    words: goal.words.slice(0, 6),
    level: `${schedule.currentLevel}→${schedule.targetLevel}`,
  };
}
