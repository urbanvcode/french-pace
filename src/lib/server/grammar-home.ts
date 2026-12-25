// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import "server-only";
import { db } from "../db";
import { readLabShelf } from "../grammar-lab/history";
import { studioAvailability } from "../grammar-lab/studio-availability";
import { GRAMMAR_TOPICS } from "../grammar-topics";
import { localDate, readJson } from "../schedule/planner";

/** What the programmes did with a notion: how many times, when last, and when it comes next. */
export type Met = { times: number; last: string | null; next: string | null };
export type GrammarHome = Awaited<ReturnType<typeof grammarHome>>;

/** Everything the Grammaire tab shows: the saved lessons, the notions they cover, and the programme's own. */
export async function grammarHome() {
  const [shelf, lessons, days] = await Promise.all([
    readLabShelf(),
    studioAvailability(),
    db.scheduleDay.findMany({ where: { activitiesJson: { contains: '"grammar"' } }, orderBy: { dateKey: "asc" }, select: { dateKey: true, activitiesJson: true, schedule: { select: { active: true } } } }),
  ]);
  const today = localDate(), met: Record<string, Met> = {}, known = new Set(GRAMMAR_TOPICS.map((topic) => topic.id));
  for (const day of days)
    for (const activity of readJson(day.activitiesJson, []) as { skill?: string; conceptId?: string; checked?: boolean }[]) {
      const id = activity.conceptId;
      if (activity.skill !== "grammar" || !id || !known.has(id)) continue;
      const one = (met[id] ??= { times: 0, last: null, next: null });
      if (activity.checked) { one.times++; one.last = day.dateKey; }
      else if (day.schedule.active && day.dateKey >= today) one.next ??= day.dateKey;
    }
  return { shelf, lessons, met, today };
}
