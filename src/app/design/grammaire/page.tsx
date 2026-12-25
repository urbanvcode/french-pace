// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import PageWash from "@/components/ui/PageWash";
import { db } from "@/lib/db";
import { readLabShelf } from "@/lib/grammar-lab/history";
import { studioAvailability } from "@/lib/grammar-lab/studio-availability";
import { GRAMMAR_TOPICS } from "@/lib/grammar-topics";
import { localDate, readJson } from "@/lib/schedule/planner";
import Grammar, { type Met } from "./Grammar";
import Book from "./Book";
import Calm from "./Calm";
import Notions from "./Notions";
import Speaking from "./Speaking";

export const dynamic = "force-dynamic";

/** Sample of the Grammaire tab, on the real lessons and the real programme. Nothing here writes. */
export default async function GrammarSample({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const Sample = { "1": Grammar, "2": Speaking, "3": Notions, "5": Calm }[(await searchParams).v ?? ""] ?? Book;
  const [shelf, available, days] = await Promise.all([
    readLabShelf(),
    studioAvailability(),
    db.scheduleDay.findMany({ where: { activitiesJson: { contains: "conceptId" } }, orderBy: { dateKey: "asc" }, select: { dateKey: true, activitiesJson: true, schedule: { select: { active: true } } } }),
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
  return <><PageWash skill="grammar" /><Sample shelf={shelf} lessons={available} met={met} today={today} /></>;
}
