// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../db";
import { USEFUL_EXPRESSIONS } from "../expression-packs";
import type { ServerNotice } from "../notifications";
import { activitiesFor, addDays, dateOrdinal, formatMinutes, localDate, weekStart, weekday } from "../schedule/planner";
import { FREE_SHIELDS, MILESTONES, STREAK_MINUTES, computeStreak } from "../streak/engine";
import { streakInputs } from "./streak-data";
import { freeContext } from "./free-french-context";

export type WelcomeKind = "running" | "first" | "joker" | "comeback" | "milestone" | "sunday";
export type WelcomePayload = {
  kind: WelcomeKind;
  days: number;
  previousDays: number;
  week: ReturnType<typeof computeStreak>["week"];
  weekMinutes?: number[];
  weekWords?: number;
  daysAway?: number;
  today: { minutes: number; theme: string };
  yesterday?: { minutes: number; words: number } | null;
  free?: { label: string; minutes: number } | null;
  expression: { french: string; meaning: string };
  scheduleId: string | null;
};

/** The day's expression: from the app's useful expressions, at the learner's level, one per day. */
function expressionOf(date: string, level: string) {
  const pool = USEFUL_EXPRESSIONS.filter((e) => level.includes(e.level)) ;
  const list = pool.length ? pool : USEFUL_EXPRESSIONS;
  const pick = list[Math.abs(Math.floor(dateOrdinal(date))) % list.length];
  return { french: pick.phrase, meaning: pick.context };
}

/**
 * What the day's first moment says (30 Nov 2026). The situation, in order: the very first day,
 * back after a break of two days or more, a joker that saved yesterday, a milestone reached
 * yesterday, Sunday's week, or a running streak. Reads only.
 */
export async function welcomeFor(today = localDate()): Promise<WelcomePayload> {
  const inputs = await streakInputs(today);
  const { loadGame } = await import("./streak-shields");
  const game = await loadGame();
  const streak = computeStreak(inputs, today, { shields: game.shields, autoApply: game.autoApply, freePerMonth: FREE_SHIELDS, freeFrom: game.launch || today });
  const yesterday = addDays(today, -1);
  const byDate = new Map(inputs.map((d) => [d.date, d]));
  const schedule = await db.studySchedule.findFirst({
    where: { active: true, track: { not: "on_demand" } },
    include: { days: { where: { dateKey: today } } },
  });
  const context = await freeContext(today);
  const before = streak.streakBeforeToday;
  const kind: WelcomeKind =
    streak.totalDaysStudied === 0 || (streak.totalDaysStudied === 1 && streak.todayCounted)
      ? "first"
      : streak.daysAway >= 2 && before === 0
        ? "comeback"
        : streak.jokerDates.includes(yesterday)
          ? "joker"
          : MILESTONES.includes(before) && streak.lastActiveDate === yesterday
            ? "milestone"
            : weekday(today) === 7
              ? "sunday"
              : "running";
  const days = streak.todayCounted ? streak.currentStreak : before;
  const startOfDay = new Date(`${yesterday}T00:00:00`);
  const endOfDay = new Date(`${today}T00:00:00`);
  const reviewed = await db.reviewLog.count({ where: { createdAt: { gte: startOfDay, lt: endOfDay } } });
  const yesterdayMinutes = byDate.get(yesterday)?.minutes || 0;
  const freeYesterday = await db.practiceSession.findMany({ where: { kind: "free_french_log", reference: yesterday } });
  const freeMinutes = freeYesterday.reduce((n, row) => n + Math.round((row.durationSeconds || 0) / 60), 0);
  const monday = weekStart(today);
  return {
    kind,
    days,
    previousDays: kind === "running" || kind === "milestone" ? Math.max(0, days - 1) : days,
    week: streak.week,
    weekMinutes: kind === "sunday" ? Array.from({ length: 7 }, (_, i) => byDate.get(addDays(monday, i))?.minutes || 0) : undefined,
    weekWords: kind === "sunday" ? await db.reviewLog.count({ where: { createdAt: { gte: new Date(`${monday}T00:00:00`), lt: new Date(`${addDays(today, 1)}T00:00:00`) } } }) : undefined,
    daysAway: streak.daysAway,
    today: { minutes: schedule?.days[0] && !schedule.days[0].isRestDay ? schedule.days[0].totalMinutes : 0, theme: context.theme },
    yesterday: yesterdayMinutes || reviewed ? { minutes: yesterdayMinutes, words: reviewed } : null,
    free: freeMinutes ? { label: "de Français libre hier", minutes: freeMinutes } : null,
    expression: expressionOf(today, schedule ? `${schedule.currentLevel} ${schedule.targetLevel}` : "B1"),
    scheduleId: schedule?.id || null,
  };
}

const within = (date: string | null | undefined, today: string, days: number) =>
  !!date && date <= today && dateOrdinal(today) - dateOrdinal(date) < days;

/**
 * The bell's encouragement (30 Nov 2026): the streak at risk in the evening, a streak milestone, the
 * week's recap on Sunday and Monday, and real milestones (words saved, hours of listening, a first
 * exam simulation) reached in the past week. Worked out from dates, so nothing is stored.
 */
export async function encouragementNotices(now = new Date()): Promise<ServerNotice[]> {
  const today = localDate(now);
  const inputs = await streakInputs(today);
  const { loadGame } = await import("./streak-shields");
  const game = await loadGame();
  const streak = computeStreak(inputs, today, { shields: game.shields, autoApply: game.autoApply, freePerMonth: FREE_SHIELDS, freeFrom: game.launch || today });
  const notices: ServerNotice[] = [];
  const todayFacts = inputs.find((d) => d.date === today);
  if (streak.streakBeforeToday > 0 && !streak.todayCounted && now.getHours() >= 18 && todayFacts?.expected !== false) {
    const left = Math.max(1, STREAK_MINUTES - (todayFacts?.minutes || 0));
    notices.push({
      id: `streak-risk:${today}`,
      kind: "streak",
      title: `Encore ${left} min pour garder votre série`,
      line: `${streak.streakBeforeToday} jours d’affilée · l’objectif du jour ou un peu de Français libre suffit`,
      href: "/schedule",
    });
  }
  if (MILESTONES.includes(streak.currentStreak) && within(streak.lastActiveDate, today, 2))
    notices.push({
      id: `streak-milestone:${streak.currentStreak}:${streak.lastActiveDate}`,
      kind: "milestone",
      title: `${streak.currentStreak} jours d’affilée !`,
      line: "Nouveau palier pour votre série",
      href: "/schedule",
    });
  const day = weekday(today);
  if (day === 7 || day === 1) {
    const from = day === 7 ? weekStart(today) : addDays(weekStart(today), -7);
    const week = Array.from({ length: 7 }, (_, i) => addDays(from, i));
    const minutes = week.map((d) => inputs.find((x) => x.date === d)?.minutes || 0);
    const total = minutes.reduce((a, b) => a + b, 0);
    if (total > 0) {
      const best = minutes.indexOf(Math.max(...minutes));
      const words = await db.reviewLog.count({
        where: { createdAt: { gte: new Date(`${from}T00:00:00`), lt: new Date(`${addDays(from, 7)}T00:00:00`) } },
      });
      notices.push({
        id: `recap:${from}`,
        kind: "recap",
        title: day === 7 ? "Votre semaine en un coup d’œil" : "Votre semaine passée",
        line: `${formatMinutes(total)} de français · ${words} mots revus · meilleur jour : ${["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"][best]}`,
        href: "/progress",
      });
    }
  }
  notices.push(...(await realMilestones(today)));
  // Badge tiers won in the last two days (dated by Ma série, 8 Dec 2026).
  const { ALL_BADGES } = await import("../badges/catalogue");
  for (const badge of ALL_BADGES) {
    const dates = game.badges[badge.id] || [];
    dates.forEach((date, i) => {
      if (within(date, today, 2))
        notices.push({ id: `badge:${badge.id}:${i + 1}`, kind: "milestone", title: `Nouveau badge : ${badge.name}`, line: `Étape ${i + 1} · ${badge.by}`, href: "/serie" });
    });
  }
  return notices;
}

const WORD_STEPS = [100, 250, 500, 1000];
const LISTENING_HOURS = [10, 25, 50];
async function realMilestones(today: string): Promise<ServerNotice[]> {
  const notices: ServerNotice[] = [];
  // Words saved: the date of the 100th, 250th… word.
  const saved = await db.vocabularyItem.findMany({ where: { saved: true }, select: { createdAt: true }, orderBy: { createdAt: "asc" } });
  for (const step of WORD_STEPS) {
    const reached = saved[step - 1] ? localDate(saved[step - 1].createdAt) : null;
    if (within(reached, today, 7))
      notices.push({ id: `milestone:words:${step}`, kind: "milestone", title: `${step} mots enregistrés !`, line: "Votre vocabulaire grandit", href: "/vocabulary" });
  }
  // Listening: validated listening minutes, day by day, and the day each step was crossed.
  const days = await db.scheduleDay.findMany({ where: { dateKey: { lte: today } }, orderBy: { dateKey: "asc" } });
  let listening = 0;
  let simulation: string | null = null;
  const crossed = new Map<number, string>();
  for (const d of days) {
    for (const a of activitiesFor(d)) {
      if (!a.checked) continue;
      if (a.skill === "listening") listening += a.minutes;
      if (!simulation && a.brief?.dayRole === "simulation") simulation = d.dateKey;
    }
    for (const hours of LISTENING_HOURS) if (listening >= hours * 60 && !crossed.has(hours)) crossed.set(hours, d.dateKey);
  }
  for (const [hours, date] of crossed)
    if (within(date, today, 7))
      notices.push({ id: `milestone:listening:${hours}`, kind: "milestone", title: `${hours} h d’écoute !`, line: "Votre oreille s’habitue au français", href: "/progress" });
  if (within(simulation, today, 7))
    notices.push({ id: "milestone:first-simulation", kind: "milestone", title: "Première simulation d’examen !", line: "Vous avez fait votre premier entraînement en conditions réelles", href: "/schedule" });
  return notices;
}
