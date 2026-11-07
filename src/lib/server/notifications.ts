import fs from "node:fs/promises";
import path from "node:path";
import { parseActivities } from "@/lib/dashboard-summary";
import { db } from "@/lib/db";
import { latestUpdate, type ServerNotice } from "@/lib/notifications";
import { localDate } from "@/lib/schedule/planner";
import { loadPatterns } from "@/lib/server/answer-patterns";

const MISSED_WITHIN_DAYS = 7;
/** Enough attempts to know what's still being missed, kept small as this runs on every read. */
const PATTERN_ATTEMPTS = 30;
const PATTERN_DAYS = 30;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Today's plan, and the latest day of the past week left unfinished. A rest day asks for nothing. */
async function planNotices(now: Date): Promise<ServerNotice[]> {
  const today = localDate(now);
  const since = localDate(new Date(now.getTime() - MISSED_WITHIN_DAYS * 86_400_000));
  const days = await db.scheduleDay.findMany({
    where: { dateKey: { gte: since, lte: today }, schedule: { active: true } },
    orderBy: [{ dateKey: "desc" }, { schedule: { createdAt: "desc" } }],
    select: {
      dateKey: true,
      isRestDay: true,
      completed: true,
      totalMinutes: true,
      activitiesJson: true,
      schedule: { select: { createdAt: true } },
    },
  });
  const seen = new Set<string>();
  const notices: ServerNotice[] = [];
  const missed: string[] = [];
  for (const day of days) {
    if (seen.has(day.dateKey)) continue;
    seen.add(day.dateKey);
    if (day.isRestDay || day.completed) continue;
    const left = parseActivities(day.activitiesJson).filter((activity) => !activity.checked).length;
    if (!left) continue;
    if (day.dateKey === today)
      notices.push({
        id: `plan:${today}`,
        kind: "plan",
        title: `${plural(left, "activité")} à faire aujourd’hui`,
        line: `Votre programme · ${day.totalMinutes} min prévues au total`,
        href: "/schedule",
      });
    // A plan made today can hold earlier dates: those were never asked of the learner.
    else if (day.dateKey >= localDate(day.schedule.createdAt)) missed.push(day.dateKey);
  }
  if (missed.length)
    notices.push({
      id: `missed:${missed[0]}`,
      kind: "missed",
      title: missed.length === 1 ? "Un jour de votre programme n’a pas été terminé" : `${missed.length} jours de votre programme n’ont pas été terminés`,
      line: "Vous pouvez le reprendre dans Planifier",
      href: "/schedule",
    });
  return notices;
}

/** Saved words whose review date has come, read the way the dashboard reads them. */
async function wordNotices(now: Date): Promise<ServerNotice[]> {
  const due = await db.vocabularyItem.count({ where: { saved: true, nextReviewDate: { lte: now } } });
  if (!due) return [];
  return [
    {
      id: `review:${localDate(now)}`,
      kind: "review",
      title: `${plural(due, "mot")} à revoir`,
      line: "Votre révision du jour",
      href: "/flashcards?mode=vocabulary",
    },
  ];
}

/** What the last attempts still get wrong, from 11.4's patterns: nothing new is worked out here. */
async function mistakeNotices(now: Date): Promise<ServerNotice[]> {
  const { next } = await loadPatterns({ days: PATTERN_DAYS, now }, PATTERN_ATTEMPTS);
  if (!next.length) return [];
  return [
    {
      id: `mistakes:${localDate(now)}`,
      kind: "mistakes",
      title: `${plural(next.length, "point")} à revoir`,
      line: next.map((target) => target.label).join(" · "),
      href: "/analyser/tendances",
    },
  ];
}

async function updateNotices(): Promise<ServerNotice[]> {
  const update = latestUpdate(await fs.readFile(path.join(process.cwd(), "CHANGELOG.md"), "utf8"));
  if (!update) return [];
  return [
    {
      id: `update:${update.version}`,
      kind: "update",
      title: "FrenchPrep a changé",
      line: `Version ${update.version.replace("+", ".")}`,
      details: update.bullets,
    },
  ];
}

/** One source failing leaves the others. Nothing here writes, and nothing calls an AI. */
export async function loadServerNotices(now = new Date()): Promise<ServerNotice[]> {
  const parts = await Promise.allSettled([
    planNotices(now),
    wordNotices(now),
    mistakeNotices(now),
    updateNotices(),
  ]);
  return parts.flatMap((part) => (part.status === "fulfilled" ? part.value : []));
}
