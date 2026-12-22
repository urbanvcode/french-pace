// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { SkillId } from "@/lib/skill-appearance";

/**
 * « Mes progrès »: what the learner's marked answers say. No database, no React. Every verdict needs
 * enough answers: a percentage made of three questions says nothing about someone's French.
 */
export type Marked = { at: Date; skill: SkillId; score: number; total: number };
export type SkillPoint = { month: string; value: number };
export type SkillReport = {
  id: SkillId;
  /** Out of a hundred; null when there is too little to judge, or nothing is marked (speaking). */
  value: number | null;
  trend: "up" | "down" | "steady" | null;
  /** Points gained or lost against the two months before. */
  change: number;
  /** Too few answers in the last month: the value is then the last three months'. */
  older: boolean;
  months: SkillPoint[];
  /** Activities, texts or conversations finished in the last month. */
  recent: number;
  lastKey: string | null;
};

const DAY = 86_400_000;
export const RECENT_DAYS = 30;
const BEFORE_DAYS = 90;
/** Answers, out of which a percentage begins to mean something. A marked text counts for ten. */
export const ENOUGH = 20;
export const TEXT_WEIGHT = 10;
/** Less than this is noise. */
const STEP = 5;
/** A competence left this long is worth a reminder. */
const QUIET_DAYS = 10;

const share = (items: Marked[]) => {
  const total = items.reduce((sum, item) => sum + item.total, 0);
  return { total, value: total ? Math.round((items.reduce((sum, item) => sum + item.score, 0) / total) * 100) : 0 };
};
const monthOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
const keyOf = (date: Date) => `${monthOf(date)}-${String(date.getDate()).padStart(2, "0")}`;

export function skillReport(id: SkillId, marked: Marked[], done: Date[], now: Date): SkillReport {
  const own = marked.filter((item) => item.skill === id && item.total > 0 && item.at <= now);
  const age = (item: { at: Date }) => (now.getTime() - item.at.getTime()) / DAY;
  const recent = share(own.filter((item) => age(item) <= RECENT_DAYS));
  const before = share(own.filter((item) => age(item) > RECENT_DAYS && age(item) <= BEFORE_DAYS));
  const all = share(own.filter((item) => age(item) <= BEFORE_DAYS));
  const judged = recent.total >= ENOUGH;
  const value = judged ? recent.value : all.total >= ENOUGH ? all.value : null;
  const change = judged && before.total >= ENOUGH ? recent.value - before.value : 0;
  const trend = !judged || before.total < ENOUGH ? null : change >= STEP ? "up" : change <= -STEP ? "down" : "steady";
  const months: SkillPoint[] = [];
  for (let back = 3; back >= 0; back--) {
    const month = monthOf(new Date(now.getFullYear(), now.getMonth() - back, 1));
    const part = share(own.filter((item) => monthOf(item.at) === month));
    if (part.total >= TEXT_WEIGHT) months.push({ month, value: part.value });
  }
  const last = done.filter((date) => date <= now).sort((a, b) => b.getTime() - a.getTime())[0];
  return {
    id, value, trend, change, months,
    older: value !== null && !judged,
    recent: done.filter((date) => date <= now && (now.getTime() - date.getTime()) / DAY <= RECENT_DAYS).length,
    lastKey: last ? keyOf(last) : null,
  };
}

/** What to work on now: the competence furthest behind, a falling one first among equals. */
export function weakest(reports: SkillReport[]) {
  const judged = reports.filter((item) => item.value !== null);
  const need = (item: SkillReport) => 100 - item.value! + (item.trend === "down" ? 15 : 0);
  const [first] = [...judged].sort((a, b) => need(b) - need(a));
  // All is well: nothing is « holding you back ».
  return first && (first.value! < 80 || first.trend === "down") ? first : null;
}

/** A competence left aside, the longest first; one never practised comes last. */
export function leftAside(reports: SkillReport[], now: Date, except?: SkillId) {
  const quiet = reports
    .filter((item) => item.id !== except)
    .map((item) => ({ item, days: item.lastKey ? Math.floor((now.getTime() - Date.parse(`${item.lastKey}T12:00:00`)) / DAY) : null }))
    .filter(({ days }) => days === null || days >= QUIET_DAYS)
    .sort((a, b) => (b.days ?? -1) - (a.days ?? -1));
  return quiet[0]?.item ?? null;
}

export type Road = {
  title: string;
  from: string;
  to: string;
  endKey: string;
  daysLeft: number;
  planned: number;
  validated: number;
  /** Minutes the programme had asked for before today. */
  expected: number;
  late: number;
  /** Minutes per study day left, to finish on time. */
  perDay: number | null;
};
export type RoadDay = { dateKey: string; rest: boolean; planned: number; validated: number };
export function roadOf(programme: { title: string; currentLevel: string; targetLevel: string; endDate: string }, days: RoadDay[], today: string): Road {
  const study = days.filter((day) => !day.rest && day.planned > 0);
  const sum = (list: RoadDay[], key: "planned" | "validated") => list.reduce((total, day) => total + day[key], 0);
  const planned = sum(study, "planned");
  const validated = sum(study, "validated");
  const expected = sum(study.filter((day) => day.dateKey < today), "planned");
  const left = study.filter((day) => day.dateKey >= today).length;
  const missing = Math.max(0, planned - validated);
  // A quarter of an hour late is not late.
  const late = expected - validated > 15 ? expected - validated : 0;
  return {
    title: programme.title,
    from: programme.currentLevel,
    to: programme.targetLevel,
    endKey: programme.endDate,
    daysLeft: Math.max(0, Math.round((Date.parse(`${programme.endDate}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / DAY)),
    planned, validated, expected, late,
    perDay: left && missing ? Math.ceil(missing / left / 5) * 5 : null,
  };
}
