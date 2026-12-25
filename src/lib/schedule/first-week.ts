// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readJson, type Activity } from "./planner";

/** One of the first days, as it is read before the programme is kept. */
export type FirstDay = {
  date: string;
  topic: string;
  situation: string;
  /** False when it still waits with a situation of the bank. */
  written: boolean;
  input?: { skill: "reading" | "listening"; title: string };
  output?: { skill: "writing" | "speaking"; title: string };
  words: string[];
  grammar?: string;
};
export function firstWeekOf(days: { dateKey: string; isRestDay: boolean; activitiesJson: string }[], count = 7): FirstDay[] {
  return days.filter(({ isRestDay }) => !isRestDay).slice(0, count).map(({ dateKey, activitiesJson }) => {
    const activities = readJson<Activity[]>(activitiesJson, []), by = (role: string) => activities.find((activity) => activity.brief?.dayRole === role);
    const input = by("input"), output = by("output"), any = input ?? output ?? activities.find((activity) => activity.brief?.mission), mission = any?.brief?.mission;
    return {
      date: dateKey,
      topic: mission?.topic ?? activities[0]?.title ?? "",
      situation: mission?.situation ?? "",
      written: !!mission?.document,
      ...(input ? { input: { skill: input.skill as "reading" | "listening", title: input.title } } : {}),
      ...(output ? { output: { skill: output.skill as "writing" | "speaking", title: output.title } } : {}),
      words: any?.brief?.targets.words.slice(0, 6) ?? [],
      grammar: any?.brief?.targets.grammarTitle,
    };
  });
}
