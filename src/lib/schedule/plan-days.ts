// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { generateFullCurriculum, type CurriculumConfig, type GeneratedScheduleDay } from "../ai/curriculum-generator";
import { wordKey, type DayStory } from "./day-story";
import type { DayFrame, EngineState } from "./engine";
import { addDays, readJson, type Activity } from "./planner";
import { writeDays, type DaysCall, type DaysRequest } from "./write-days";

/** Two weeks are written at a time: far enough to link the days, near enough to still fit the learner. */
export const WRITTEN_AHEAD = 14;
export type DaysWishes = Pick<DaysRequest, "subjects" | "avoid" | "situations" | "wish">;

/** A day whose own story was written, as opposed to one that waits with a situation of the bank. */
export const isWritten = (activitiesJson: string) => readJson<Activity[]>(activitiesJson, []).some((activity) => activity.brief?.mission?.document);

/** The story of a written day, read back from its activities, so the engine can lay the day out again. */
export function storyOf(date: string, activitiesJson: string): DayStory | null {
  const activities = readJson<Activity[]>(activitiesJson, []), by = (role: string) => activities.find((activity) => activity.brief?.dayRole === role);
  // A light day may have no vocabulary activity: its words are still the ones its document and its task were written with.
  const source = by("output") ?? by("input"), mission = source?.brief?.mission, words = by("vocabulary")?.focusItems ?? source?.brief?.targets.words ?? [];
  if (!mission?.document || !words.length) return null;
  const { topic, setting, situation, document, task, twist, link } = mission;
  const titles = Object.fromEntries((["input", "vocabulary", "grammar", "output"] as const).flatMap((role) => (by(role)?.title ? [[role, by(role)!.title]] : [])));
  const recall = by("exit")?.title;
  return { date, topic, situation, document, task, words, titles: { ...titles, ...(recall ? { recall } : {}) }, ...(setting ? { setting } : {}), ...(twist ? { twist } : {}), ...(link ? { link } : {}), ...(by("grammar")?.grammarTopicId ? { grammarTopicId: by("grammar")!.grammarTopicId } : {}) };
}

/**
 * One way for a new programme, a recalculation, an extension and a single day: the engine lays out every
 * session, the writer tells the next ones, and the engine builds its activities around them. Days the writer
 * couldn't give keep a situation of the bank, so a programme is never without its days.
 */
export async function planWrittenDays(input: { config: CurriculumConfig; from: string; days?: number; learner: DaysWishes; call: DaysCall; /** Subjects just turned down. */ refused?: DaysRequest["before"] }): Promise<{ days: GeneratedScheduleDay[]; written: string[]; faults: string[] }> {
  const { config, from } = input, until = addDays(from, input.days ?? WRITTEN_AHEAD);
  const frames: DayFrame[] = [];
  let words: string[] = [], known = new Set<string>();
  const before: DaysRequest["before"] = [...(input.refused ?? [])];
  const onFrame = (frame: DayFrame, state: EngineState) => {
    if (frame.date < from || frame.date >= until || config.stories?.[frame.date]) return;
    if (!frames.length) {
      known = new Set(state.words);
      words = [...state.introductions.values()].filter(({ skill }) => skill === "vocabulary").flatMap(({ focusItems }) => focusItems);
    }
    frames.push(frame);
  };
  const outline = generateFullCurriculum({ ...config, onFrame });
  if (!frames.length) return { days: outline, written: [], faults: [] };
  // The points of the first day serve the whole stretch: what each still needs is counted from there.
  const offered = frames[0].grammar;
  for (const frame of frames) frame.grammar = [...offered, ...frame.grammar.filter(({ id }) => !offered.some((point) => point.id === id)).map((point) => ({ ...point, begun: false }))];
  const told = new Set(frames.map(({ date }) => date));
  for (const day of [...(config.earlier ?? []), ...outline.filter(({ dateKey }) => dateKey < from).map(({ dateKey, activitiesJson }) => ({ dateKey, activities: readJson<Activity[]>(activitiesJson, []) }))]) {
    const mission = day.activities.find((activity) => activity.brief?.mission)?.brief?.mission;
    if (mission && !told.has(day.dateKey)) before.push({ date: day.dateKey, topic: mission.topic, situation: mission.situation });
  }
  // Days already written further on: their subjects and expressions are taken too.
  for (const day of config.preservedDays ?? []) {
    if (day.dateKey < from || told.has(day.dateKey) || !config.lockedDates?.includes(day.dateKey) || !isWritten(day.activitiesJson)) continue;
    const activities = readJson<Activity[]>(day.activitiesJson, []), mission = activities.find((activity) => activity.brief?.mission)!.brief!.mission!;
    before.push({ date: day.dateKey, topic: mission.topic, situation: mission.situation });
    for (const word of storyOf(day.dateKey, day.activitiesJson)?.words ?? []) { known.add(wordKey(word)); words.push(word); }
  }
  for (const story of Object.values(config.stories ?? {})) {
    before.push({ date: story.date, topic: story.topic, situation: story.situation });
    for (const word of story.words) { known.add(wordKey(word)); words.push(word); }
  }
  const request: DaysRequest = { frames, exam: config.track === "exam" ? ({ tcf: "TCF Canada", tef: "TEF Canada", delf_b1: "DELF B1", delf_b2: "DELF B2" }[config.examType || "tcf"] ?? "") : "", targetLevel: config.targetLevel, before, known, recentWords: words, ...input.learner };
  const { stories, faults } = await writeDays(request, input.call);
  const byDate: Record<string, DayStory> = { ...config.stories, ...Object.fromEntries(stories.map((story) => [story.date, story])) };
  return { days: generateFullCurriculum({ ...config, stories: byDate }), written: stories.map(({ date }) => date), faults };
}
