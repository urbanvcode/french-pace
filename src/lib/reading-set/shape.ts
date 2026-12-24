// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Activity } from "@/lib/schedule/planner";

/**
 * A long reading (the user, 24 Dec 2026): four short texts, two medium ones and a long one, read one at a
 * time. One text and eight questions took ten minutes of a fifty-minute slot.
 */
export type TextSize = "short" | "medium" | "long";
export const SET_SHAPE: { size: TextSize; questions: number; least: number }[] = [
  ...Array.from({ length: 4 }, () => ({ size: "short" as const, questions: 3, least: 2 })),
  ...Array.from({ length: 2 }, () => ({ size: "medium" as const, questions: 5, least: 4 })),
  { size: "long", questions: 6, least: 5 },
];
/** Questions that ask to think, not to find: at least this many in a text of each size (they scored 7 or 8 out of 8). */
export const THINKING: Record<TextSize, number> = { short: 1, medium: 3, long: 4 };
/** Never fewer, whatever the checks refuse: a weak question is replaced, not only removed. */
export const SET_LEAST = 25;
export const SET_FROM_MINUTES = 28;

/** The plan's own long readings. One made on demand keeps the texts the learner asked for. */
export const isReadingSet = (activity: Pick<Activity, "skill" | "minutes" | "brief" | "requestedFormat">) =>
  activity.skill === "reading" && !!activity.brief && activity.minutes >= SET_FROM_MINUTES;

const WORDS: Record<TextSize, [number, number]> = { short: [60, 90], medium: [130, 185], long: [240, 330] };
export function wordRange(size: TextSize, level: string) {
  const scale = /^A/iu.test(level) ? 0.8 : /^B2/iu.test(level) ? 1.15 : /^C/iu.test(level) ? 1.3 : 1;
  const [min, max] = WORDS[size];
  return { min: Math.round(min * scale), max: Math.round(max * scale) };
}
export const countWords = (text: string) => text.trim().split(/\s+/u).filter(Boolean).length;
