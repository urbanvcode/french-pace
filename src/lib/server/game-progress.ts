// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../db";
import { ALL_BADGES, DEFI_THEMES, tierFor, type BadgeMetric } from "../badges/catalogue";
import { ALL_STAMPS, stampsWon } from "../badges/stamps";
import { activitiesFor, addDays, dailyGoal, localDate, validatedMinutes, weekStart, weekday } from "../schedule/planner";
import type { StreakSummary } from "../streak/engine";
import { defiStreak } from "../defi-rules";
import { defiMinutesByDate, defiResults, type DefiResult } from "./defi";
import { freeMinutesByDate } from "./free-french";
import { gameTurn, loadGame, saveGame, streakWithShields, type GameState } from "./streak-shields";

/*
 * The game layer's numbers (8 Dec 2026, private/docs/plans/gamification.md): the weekly goal ring and the
 * count behind each badge and stamp. They count from the day the game began (`launch`), with no
 * history before it. Everything is read from what the app already keeps, plus the few counters the
 * game keeps itself (word cards opened, scenes played).
 */

const FALLBACK_WEEK = 150;
const SHORT_MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const shortDate = (date: string) => `${Number(date.slice(8))} ${SHORT_MONTHS[Number(date.slice(5, 7)) - 1]}`;
const since = (launch: string) => new Date(`${launch}T00:00:00`);

export type WeekProgress = {
  target: number;
  /** Whether the target follows the programme (null weeklyTarget) or was set by hand. */
  fromPlan: boolean;
  plan: number;
  free: number;
  defi: number;
  total: number;
  /** The eight weeks before this one, oldest first. */
  past: { start: string; label: string; minutes: number }[];
};

/** Minutes of plan work each day, read the way the streak reads them. */
async function planMinutesByDate(today: string) {
  const schedules = await db.studySchedule.findMany({ where: { track: { not: "on_demand" } }, include: { days: true } });
  const active = schedules.find((s) => s.active);
  const minutes = new Map<string, number>();
  for (const schedule of schedules)
    for (const day of schedule.days) {
      if (day.dateKey > today) continue;
      if (active && schedule.id !== active.id && day.dateKey >= active.startDate) continue;
      minutes.set(day.dateKey, (minutes.get(day.dateKey) || 0) + validatedMinutes(day));
    }
  return { minutes, active };
}

export async function weekProgress(today = localDate(), game?: GameState): Promise<WeekProgress> {
  const state = game || (await loadGame());
  const [{ minutes: plan, active }, free, defi] = await Promise.all([planMinutesByDate(today), freeMinutesByDate(), defiMinutesByDate()]);
  const monday = weekStart(today);
  let target = state.weeklyTarget;
  if (!target && active) {
    const days = await db.scheduleDay.findMany({ where: { scheduleId: active.id, dateKey: { gte: monday, lte: addDays(monday, 6) }, isRestDay: false } });
    target = days.reduce((n, d) => n + d.totalMinutes, 0) || Math.round(active.hoursPerDay * 60 * 5);
  }
  target = Math.max(30, target || FALLBACK_WEEK);
  const sum = (map: Map<string, number>, from: string) => {
    let n = 0;
    for (let i = 0; i < 7; i++) n += map.get(addDays(from, i)) || 0;
    return n;
  };
  const now = { plan: sum(plan, monday), free: sum(free, monday), defi: sum(defi, monday) };
  const past = Array.from({ length: 8 }, (_, i) => {
    const start = addDays(monday, -7 * (8 - i));
    return { start, label: shortDate(start), minutes: sum(plan, start) + sum(free, start) + sum(defi, start) };
  });
  return { target, fromPlan: !state.weeklyTarget, ...now, total: now.plan + now.free + now.defi, past };
}

/** The longest run since launch, read from the streak's own day states. */
function longestSince(streak: StreakSummary, launch: string) {
  let run = 0;
  let best = 0;
  for (const date of Object.keys(streak.days).sort()) {
    if (date < launch) continue;
    const state = streak.days[date];
    if (state === "done" || state === "today-done" || state === "joker") best = Math.max(best, ++run);
    else if (state === "missed") run = 0;
  }
  return best;
}

/** Sum over runs of consecutive items of floor(run / size). */
function blocks(flags: boolean[], size: number) {
  let run = 0;
  let count = 0;
  for (const on of flags) {
    if (on) run++;
    else {
      count += Math.floor(run / size);
      run = 0;
    }
  }
  return count + Math.floor(run / size);
}
function consecutiveDayBlocks(dates: string[], size: number) {
  const sorted = [...new Set(dates)].sort();
  const flags: boolean[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i && addDays(sorted[i - 1], 1) !== sorted[i]) flags.push(false);
    flags.push(true);
  }
  return blocks(flags, size);
}

const CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"];
const cefrRank = (level: string | undefined | null) => Math.max(0, CEFR.indexOf(String(level || "").toUpperCase().slice(0, 2)));

/** Every count the catalogue needs, from launch to today, and the stamps those same facts have won. */
async function badgeCounts(today: string, game: GameState, streak: StreakSummary, week: WeekProgress, defis: DefiResult[]) {
  const launch = game.launch || today;
  const from = since(launch);
  const counted = (state: string | undefined) => state === "done" || state === "today-done" || state === "joker";
  const doneDays = Object.keys(streak.days).filter((d) => d >= launch && (streak.days[d] === "done" || streak.days[d] === "today-done"));

  // Weeks since the launch week, each with its minutes.
  const { minutes: planByDate } = await planMinutesByDate(today);
  const [freeByDate, defiByDate] = await Promise.all([freeMinutesByDate(), defiMinutesByDate()]);
  const weeks: { start: string; minutes: number; past: boolean }[] = [];
  for (let start = weekStart(launch); start <= today; start = addDays(start, 7)) {
    let minutes = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      if (d >= launch) minutes += (planByDate.get(d) || 0) + (freeByDate.get(d) || 0) + (defiByDate.get(d) || 0);
    }
    weeks.push({ start, minutes, past: addDays(start, 6) < today });
  }
  const fullWeeks = weeks.map((w) => w.minutes >= week.target);

  let comebacks = 0;
  let lastState: string | undefined;
  for (const date of Object.keys(streak.days).sort()) {
    const state = streak.days[date];
    if (state === "rest" || state === "booked" || state === "later") continue;
    if (date >= launch && counted(state) && lastState === "missed") comebacks++;
    lastState = state;
  }

  let shieldlessMonths = 0;
  for (let month = `${launch.slice(0, 7)}-01`; ; ) {
    const next = new Date(`${month}T12:00:00`);
    next.setMonth(next.getMonth() + 1);
    const nextKey = localDate(next).slice(0, 8) + "01";
    if (month >= launch && addDays(nextKey, -1) < today) {
      const inMonth = (d: string) => d >= month && d < nextKey;
      const missed = Object.keys(streak.days).some((d) => inMonth(d) && streak.days[d] === "missed");
      const shielded = streak.shieldUses.some((u) => inMonth(u.date));
      if (!missed && !shielded && Object.keys(streak.days).some(inMonth)) shieldlessMonths++;
    }
    if (nextKey > today) break;
    month = nextKey;
  }

  const weekends = new Set(doneDays.filter((d) => weekday(d) === 6 && doneDays.includes(addDays(d, 1)))).size;

  // When study happened, for Lève-tôt and Oiseau de nuit.
  const [attempts, sessions] = await Promise.all([
    db.scheduledActivityAttempt.findMany({
      where: { status: "completed", completedAt: { gte: from } },
      select: { completedAt: true, format: true, practiceSessionId: true, activityId: true, activityJson: true, helpUsed: true },
    }),
    db.practiceSession.findMany({
      where: { completedAt: { gte: from }, status: "completed" },
      select: { id: true, kind: true, reference: true, completedAt: true, score: true, questionCount: true, metaJson: true },
    }),
  ]);
  const moments = [...attempts.map((a) => a.completedAt!), ...sessions.map((s) => s.completedAt!)];
  const earlyDays = new Set(moments.filter((d) => d.getHours() < 8).map((d) => localDate(d))).size;
  const lateDays = new Set(moments.filter((d) => d.getHours() >= 22).map((d) => localDate(d))).size;

  const revision = sessions.filter((s) => s.reference === "revision");
  const answers = await db.practiceAnswer.findMany({ where: { createdAt: { gte: from } }, select: { correct: true }, orderBy: { createdAt: "asc" } });
  let bestRun = 0;
  let run = 0;
  for (const a of answers) {
    run = a.correct ? run + 1 : 0;
    bestRun = Math.max(bestRun, run);
  }

  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const perfectActivities = attempts.filter((a) => {
    const s = a.practiceSessionId ? sessionById.get(a.practiceSessionId) : undefined;
    return !!s && s.questionCount > 0 && s.score === s.questionCount;
  }).length;

  // Plan days and weeks met.
  const schedules = await db.studySchedule.findMany({ where: { track: { not: "on_demand" } }, include: { days: { where: { dateKey: { gte: launch, lte: today } } } } });
  const metDays = new Set<string>();
  const plannedDays = new Set<string>();
  /** The plan's day for each of its activities. */
  const dayOf = new Map<string, string>();
  for (const s of schedules)
    for (const day of s.days) {
      for (const activity of activitiesFor(day)) dayOf.set(activity.id, day.dateKey);
      if (day.isRestDay) continue;
      plannedDays.add(day.dateKey);
      if (dailyGoal(day).met) metDays.add(day.dateKey);
    }
  const planWeeks = weeks.filter((w) => {
    if (!w.past && weekday(today) !== 7) return false;
    const days = Array.from({ length: 7 }, (_, i) => addDays(w.start, i)).filter((d) => plannedDays.has(d));
    return days.length > 0 && days.every((d) => metDays.has(d));
  }).length;

  // Défi du jour, since launch.
  const played = defis.filter((d) => d.date >= launch);
  const playedDates = new Set(played.map((d) => d.date));
  const fullDefiWeeks = weeks.filter((w) => Array.from({ length: 7 }, (_, i) => addDays(w.start, i)).every((d) => playedDates.has(d)));
  const themeOfWeek = (start: string) => played.find((d) => d.date >= start && d.date <= addDays(start, 6))?.theme;
  const byMonth = new Map<string, number>();
  for (const d of played) byMonth.set(d.date.slice(0, 7), (byMonth.get(d.date.slice(0, 7)) || 0) + 1);

  // Exams.
  const exams = await db.practiceSession.findMany({
    where: { kind: { in: ["competency_exam_attempt", "reading_exam_attempt"] }, status: "completed" },
    select: { kind: true, score: true, questionCount: true, completedAt: true, metaJson: true },
    orderBy: { completedAt: "asc" },
  });
  let records = 0;
  const bestShare = new Map<string, number>();
  for (const e of exams) {
    if (!e.questionCount) continue;
    const share = e.score / e.questionCount;
    const before = bestShare.get(e.kind);
    if (e.completedAt && e.completedAt >= from && before !== undefined && share > before) records++;
    bestShare.set(e.kind, Math.max(before ?? 0, share));
  }
  // The level estimate: exam evaluations and graded texts, in time order.
  const writing = await db.writingSubmission.findMany({ select: { estimatedCefr: true, submittedAt: true, promptId: true }, orderBy: { submittedAt: "asc" } });
  const levels: { at: Date; rank: number }[] = [
    ...writing.map((w) => ({ at: w.submittedAt, rank: cefrRank(w.estimatedCefr) })),
    ...exams.flatMap((e) => {
      try {
        const tasks = (JSON.parse(e.metaJson || "{}")?.evaluation?.tasks || []) as { cefr?: string }[];
        return e.completedAt && tasks.length ? [{ at: e.completedAt, rank: Math.max(...tasks.map((t) => cefrRank(t.cefr))) }] : [];
      } catch {
        return [];
      }
    }),
  ].sort((a, z) => +a.at - +z.at);
  let topRank = 0;
  let skillLevels = 0;
  let levelSince = 0;
  for (const l of levels) {
    if (l.at >= from) {
      if (l.rank > topRank && topRank > 0) skillLevels++;
      levelSince = Math.max(levelSince, l.rank);
    }
    topRank = Math.max(topRank, l.rank);
  }
  const seenPrompts = new Set<string>();
  let rewrites = 0;
  for (const w of writing) {
    if (seenPrompts.has(w.promptId) && w.submittedAt >= from) rewrites++;
    seenPrompts.add(w.promptId);
  }

  const [wordsAdded, elephant, articles, tutor, lab, speakingSubs, mistakesBeaten, freeSessions, tutorMessages, notes, words] = await Promise.all([
    db.vocabularyItem.count({ where: { saved: true, createdAt: { gte: from } } }),
    db.vocabularyItem.count({ where: { saved: true, lastReviewedAt: { gte: from }, intervalDays: { gte: 60 } } }),
    db.newsProgress.count({ where: { completedAt: { gte: from } } }),
    db.tutorConversation.count({ where: { createdAt: { gte: from }, messages: { some: { role: "tutor" } } } }),
    db.grammarLabSession.count({ where: { createdAt: { gte: from }, status: "completed" } }),
    db.speakingSubmission.count({ where: { submittedAt: { gte: from } } }),
    db.weakPoint.count({ where: { beatenAt: { gte: from } } }),
    db.practiceSession.count({ where: { kind: "free_french_log", createdAt: { gte: from } } }),
    db.tutorMessage.count({ where: { role: "learner", createdAt: { gte: from } } }),
    db.scheduleDay.count({ where: { dateKey: { gte: launch }, notesJson: { notIn: ["", "{}", "[]"] } } }),
    db.vocabularyItem.findMany({ where: { saved: true }, select: { french: true, partOfSpeech: true, favorite: true, createdAt: true } }),
  ]);
  const skillOf = (json: string) => {
    try {
      return String(JSON.parse(json)?.skill || "");
    } catch {
      return "";
    }
  };
  const activities = attempts.map((a) => ({ at: a.completedAt!, skill: skillOf(a.activityJson), helped: a.helpUsed, day: dayOf.get(a.activityId) }));

  const counts: Record<string, number> = {
    streak: longestSince(streak, launch),
    ringWeeks: fullWeeks.filter(Boolean).length,
    fullMonths: blocks(fullWeeks, 4),
    comebacks,
    shieldlessMonths,
    earlyDays,
    lateDays,
    weekends,
    wordsAdded,
    cardsOpened: game.counters.cards || 0,
    wordOfDay: played.filter((d) => d.wordOfDayRight).length,
    revisionSessions: revision.length,
    bestRun,
    clearDays: game.clearDays.filter((d) => d >= launch).length,
    revisionWeeks: consecutiveDayBlocks(revision.map((s) => localDate(s.completedAt!)), 7),
    elephant,
    activities: attempts.length,
    planDays: metDays.size,
    planWeeks,
    perfectActivities,
    defis: played.length,
    threeStars: played.filter((d) => d.stars === 3).length,
    bestCombo: Math.max(0, ...played.map((d) => d.bestCombo)),
    themeWeeks: fullDefiWeeks.length,
    exams: exams.filter((e) => e.completedAt && e.completedAt >= from).length,
    level: levelSince > 0 ? levelSince : 0,
    records,
    scenes: game.counters.scenes || 0,
    pressure: game.counters.pressure || 0,
    rescues: game.counters.rescues || 0,
    speaking: attempts.filter((a) => a.format === "speaking").length + speakingSubs,
    texts: writing.filter((w) => w.submittedAt >= from).length,
    rewrites,
    articles,
    tutor,
    lab,
    grammarPoints: sessions.filter((s) => s.kind === "grammar" && s.reference !== "revision" && s.questionCount > 0 && s.score / s.questionCount >= 0.8).length,
    skillLevels,
    listening: activities.filter((a) => a.skill === "listening").length,
    reading: activities.filter((a) => a.skill === "reading").length,
    mistakesBeaten,
    freeSessions,
  };
  for (let m = 1; m <= 12; m++)
    counts[`month:${m}`] = Math.max(0, ...[...byMonth].filter(([key]) => Number(key.slice(5, 7)) === m).map(([, n]) => n));
  for (const theme of DEFI_THEMES) counts[`theme:${theme.id}`] = fullDefiWeeks.filter((w) => themeOfWeek(w.start) === theme.id).length;
  const won = stampsWon({ launch, activities, study: moments, words, streak: streak.days, tutorMessages, articles, mistakesBeaten, freeSessions, notes, wordsOfDay: counts.wordOfDay });
  return { counts: counts as Record<BadgeMetric, number>, won };
}

export type BadgeState = { id: string; value: number; tier: 0 | 1 | 2 | 3 | 4 | 5; dates: string[] };
/** One day's scored défi, as the results view shows it. */
export type DefiDay = { stars: number; points: number; right: number; total: number; bestCombo: number; seconds: number };

/** A stage won (with its number), or a stamp. */
export type News = { id: string; tier?: number };

export type GameOverview = {
  today: string;
  launch: string;
  streak: StreakSummary;
  week: WeekProgress;
  defi: { played: Record<string, number>; results: Record<string, DefiDay>; streak: number; todayDone: boolean; best: number; bestDate: string | null; todayPoints: number | null };
  badges: BadgeState[];
  /** Each stamp, with the day it was won, or null. */
  stamps: { id: string; date: string | null }[];
  /** Won and not celebrated yet, whatever the page: badges with their stage, and stamps. */
  news: News[];
};

/**
 * Everything Ma série shows, and the one place things are won: a stage or a stamp reached for the first
 * time is dated today and joins `news`, which waits until a screen has shown it (`newsSeen`).
 */
export const gameOverview = (today = localDate()): Promise<GameOverview> => gameTurn(() => overviewOf(today));
async function overviewOf(today: string): Promise<GameOverview> {
  const game = await loadGame();
  const [streak, week, defis] = await Promise.all([streakWithShields(today, game), weekProgress(today, game), defiResults()]);

  // Table rase: a Révision today and nothing left due.
  const dayStart = new Date(`${today}T00:00:00`);
  if (!game.clearDays.includes(today)) {
    const [reviewed, due] = await Promise.all([
      db.practiceSession.count({ where: { reference: "revision", status: "completed", completedAt: { gte: dayStart } } }),
      db.vocabularyItem.count({ where: { saved: true, nextReviewDate: { lte: new Date() } } }),
    ]);
    if (reviewed && !due) game.clearDays.push(today);
  }

  const { counts, won } = await badgeCounts(today, game, streak, week, defis);
  const badges = ALL_BADGES.map((badge) => {
    const value = counts[badge.metric] || 0;
    const dates = [...(game.badges[badge.id] || [])].slice(0, 5);
    // A tier once won stays won, even if a count later drops (a word deleted).
    const tier = Math.max(tierFor(badge.steps, value), dates.length) as BadgeState["tier"];
    while (dates.length < tier) {
      dates.push(today);
      game.news = [...game.news.filter((item) => item.id !== badge.id), { id: badge.id, tier: dates.length }];
    }
    game.badges[badge.id] = dates;
    return { id: badge.id, value, tier, dates };
  });
  for (const { id } of ALL_STAMPS)
    if (won.has(id) && !game.stamps[id]) {
      game.stamps[id] = today;
      game.news.push({ id });
    }
  await saveGame(game);
  const played = Object.fromEntries(defis.map((d) => [d.date, d.stars]));
  return {
    today,
    launch: game.launch || today,
    streak,
    week,
    defi: {
      played,
      streak: defiStreak(Object.keys(played), today),
      todayDone: today in played,
      results: Object.fromEntries(defis.map((d) => [d.date, { stars: d.stars, points: d.points, right: d.right, total: d.total, bestCombo: d.bestCombo, seconds: d.seconds }])),
      best: Math.max(0, ...defis.map((d) => d.points)),
      bestDate: defis.reduce<DefiResult | null>((top, d) => (d.points > 0 && (!top || d.points > top.points) ? d : top), null)?.date ?? null,
      todayPoints: defis.find((d) => d.date === today)?.points ?? null,
    },
    badges,
    stamps: ALL_STAMPS.map((stamp) => ({ id: stamp.id, date: game.stamps[stamp.id] ?? null })),
    news: game.news,
  };
}

/** These were shown: they are not celebrated again. One won again meanwhile (a higher stage) stays. */
export const newsSeen = (seen: News[]) =>
  gameTurn(async () => {
    const game = await loadGame();
    game.news = game.news.filter((item) => !seen.some((one) => one.id === item.id && (one.tier ?? 0) >= (item.tier ?? 0)));
    await saveGame(game);
  });

/** Counts the game keeps itself, bumped by the screens where they happen. */
export async function countGameEvent(event: "cards" | "scenes" | "pressure" | "rescues", by = 1) {
  await gameTurn(async () => {
    const game = await loadGame();
    game.counters[event] = (game.counters[event] || 0) + Math.max(0, Math.min(50, Math.round(by)));
    await saveGame(game);
  });
}
