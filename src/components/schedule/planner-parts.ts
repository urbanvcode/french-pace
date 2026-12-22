// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useState } from "react";
import { motionMs } from "@/lib/motion";
import { roadOf, type Road } from "@/lib/progress";
import { activitiesFor, validatedMinutes, type Activity } from "@/lib/schedule/planner";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import { skills, type SkillId } from "@/lib/skill-appearance";
import type { ActiveSchedule, ScheduleDayData } from "./ScheduleView";
import { useActivityLaunch } from "./use-activity-launch";

export type Day = { data: ScheduleDayData; key: string; week: number; rest: boolean; activities: Activity[]; done: number; total: number };
export type Week = { number: number; days: Day[]; from: string; to: string; done: number; total: number; now: boolean };

export const at = (key: string) => new Date(`${key}T12:00:00`);
export const say = (key: string, options: Intl.DateTimeFormatOptions) => at(key).toLocaleDateString("fr-FR", options);
export const upper = (text: string) => text.charAt(0).toLocaleUpperCase("fr") + text.slice(1);
export const longDate = (key: string) => say(key, { weekday: "long", day: "numeric", month: "long" });
export const skillOf = (activity: Activity): SkillId => (Object.hasOwn(skills, activity.skill) ? (activity.skill as SkillId) : "reading");
export const heading = (activity: Activity) => studentActivityCopy(activity).heading;
export const many = (count: number, one: string, more = `${one}s`) => `${count} ${count > 1 ? more : one}`;
const total = (list: Day[], key: "done" | "total") => list.reduce((sum, day) => sum + day[key], 0);

/** The programme as every part of the Planifier reads it. It changes nothing itself: the page saves. */
export function usePlanner({
  schedule,
  carried,
  today,
  selected,
  pending,
  onSelect,
  onToggle,
  onFinish,
  onAddToday,
}: {
  schedule: ActiveSchedule | null;
  /** Validated minutes by competence from the programmes before this one. */
  carried: Record<string, number>;
  today: string;
  /** The open day's date, when the programme has one. */
  selected?: string;
  pending: boolean;
  onSelect: (dateKey: string) => void;
  onToggle: (dateKey: string, activity: Activity) => void;
  onFinish: (day: ScheduleDayData) => void;
  onAddToday: (dateKey: string, activity: Activity) => void;
}) {
  const [ticked, setTicked] = useState({ id: "", count: 0 });
  // A tick blooms once, where it was made: opened again later, the activity is simply done.
  useEffect(() => {
    if (!ticked.id) return;
    const timer = setTimeout(() => setTicked((last) => ({ ...last, id: "" })), motionMs("--motion-moment"));
    return () => clearTimeout(timer);
  }, [ticked]);
  const [method, setMethod] = useState<string | null>(null);
  const { launch, launchState } = useActivityLaunch({ scheduleId: schedule?.id, onLeave: () => setMethod(null), onDetails: (activity) => setMethod(activity.id) });
  const facts = useMemo(() => {
    const days = (schedule?.days ?? []).map((data): Day => ({ data, key: data.dateKey, week: data.weekNumber, rest: data.isRestDay, activities: data.isRestDay ? [] : activitiesFor(data), done: validatedMinutes(data), total: data.isRestDay ? 0 : data.totalMinutes }));
    const weeks = [...new Set(days.map((item) => item.week))].map((number): Week => {
      const inside = days.filter((item) => item.week === number);
      return { number, days: inside, from: inside[0].key, to: inside.at(-1)!.key, done: total(inside, "done"), total: total(inside, "total"), now: inside.some((item) => item.key === today) };
    });
    // Work from earlier programmes joins both what is done and the whole.
    const bySkill = (Object.keys(skills) as SkillId[]).map((id) => {
      const own = days.flatMap((item) => item.activities).filter((activity) => skillOf(activity) === id);
      const sum = (list: Activity[]) => (carried[id] || 0) + list.reduce((minutes, activity) => minutes + activity.minutes, 0);
      return { id, done: sum(own.filter((activity) => activity.checked)), all: sum(own) };
    });
    const road: Road | null = schedule ? roadOf(schedule, days.map((item) => ({ dateKey: item.key, rest: item.rest, planned: item.total, validated: item.done })), today) : null;
    return { days, weeks, bySkill, road, byKey: new Map(days.map((item) => [item.key, item])), done: total(days, "done"), planned: total(days, "total"), before: Object.values(carried).reduce((sum, minutes) => sum + minutes, 0) };
  }, [schedule, carried, today]);
  const { days, weeks, byKey } = facts;
  const day = (selected && byKey.get(selected)) || undefined;
  const start = byKey.has(today) ? today : days.find((item) => item.key > today)?.key || days.at(-1)?.key;
  return {
    ...facts,
    today,
    pending,
    day,
    /** Where « Aujourd'hui » goes: today, or the next day the programme has. */
    start,
    week: days.filter((item) => item.week === day?.week),
    select: onSelect,
    openWeek: (number: number) => {
      const target = weeks.find((item) => item.number === number);
      const key = target?.now ? today : (target?.days.find((item) => !item.rest) ?? target?.days[0])?.key;
      if (key) onSelect(key);
    },
    toggle: (dateKey: string, activity: Activity) => {
      if (!activity.checked) setTicked((last) => ({ id: activity.id, count: last.count + 1 }));
      onToggle(dateKey, activity);
    },
    finish: onFinish,
    addToday: onAddToday,
    ticked,
    launch,
    launchState,
    /** What opening it does, in a word. */
    wordFor: (activity: Activity) => (activity.checked ? "Revoir" : launchState(activity).resumed ? "Reprendre" : "Commencer") as "Revoir" | "Reprendre" | "Commencer",
    method: method ? days.flatMap((item) => item.activities.map((activity) => ({ key: item.key, activity }))).find((item) => item.activity.id === method) : undefined,
    setMethod,
  };
}
export type Planner = ReturnType<typeof usePlanner>;
