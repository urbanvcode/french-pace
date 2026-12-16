// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { engineState, planSession } from "./engine";
import { addDays } from "./planner";
import { GRAMMAR_TOPICS, type GrammarTopic } from "../grammar-topics";
import type { DayActivity } from "../ai/curriculum-generator";

export type LessonDraft = {
  skill: "listening" | "reading" | "writing" | "speaking";
  theme: string;
  instructions?: string;
  level: string;
  exam: string;
  task?: string;
  readingFormat?: "passage" | "exam";
  readingScope?: "short" | "medium" | "full" | "targeted";
  readingFocus?: "everyday" | "professional" | "press";
  listeningScope?: "short" | "full";
  examFormat?: boolean;
};
export type CurriculumWeek = {
  week: number;
  theme: string;
  vocabulary: string[];
  grammarTopicId: string;
  inputTopics: string[];
  writingPrompts: string[];
  speakingPrompts: string[];
};
type Context = {
  curriculum?: CurriculumWeek;
  theme?: string;
  vocabulary?: string;
  grammarTopic?: GrammarTopic;
  exam?: string;
};
export const activityOutcomes: Record<string, string> = {
  listening: "Un quiz corrigé et trois informations justifiées par l’audio.",
  reading:
    "Un quiz corrigé et un résumé de deux phrases avec les idées essentielles.",
  grammar:
    "Cinq phrases personnelles corrigées et une règle reformulée avec vos mots.",
  vocabulary:
    "Six expressions comprises et réutilisées dans des phrases personnelles.",
  writing: "Un texte complet, une correction expliquée et une version révisée.",
  speaking:
    "Des répliques préparées et dites à voix haute dans le temps de l’épreuve.",
};
export function sustainableActivities(
  seeds: DayActivity[],
  hours: number,
  level: string,
  day: number,
  priorityFocus = "balanced",
  context: Context = {},
): DayActivity[] {
  const state = engineState();
  const date = addDays("2026-01-01", day - 1);
  const activities = planSession(
    {
      track: context.exam && context.exam !== "general" ? "exam" : "learning",
      examType: context.exam,
      currentLevel: level,
      targetLevel: level,
      priorityFocus,
      thematicFocus: context.theme ? [context.theme] : undefined,
    },
    state,
    date,
    Math.min(210, Math.max(1, Math.round(hours * 60))),
    0,
    day - 1,
  );
  // Compatibility for callers supplying concrete assignments: keep content, control timing and links.
  const used = new Set<number>();
  return activities.map((a) => {
    const index = seeds.findIndex(
      (seed, i) =>
        !used.has(i) && seed?.skill === a.skill && seed.title && seed.guidance,
    );
    if (index < 0) return a as DayActivity;
    used.add(index);
    const seed = seeds[index];
    const grammar = GRAMMAR_TOPICS.find(
      (t) => t.id === seed.grammarTopicId || t.title === seed.title,
    );
    return {
      ...a,
      title: seed.title,
      guidance: seed.guidance,
      steps: seed.steps || a.steps,
      deliverable: seed.deliverable || a.deliverable,
      focusItems: seed.focusItems || a.focusItems,
      appLink:
        seed.skill === "grammar"
          ? grammar
            ? `/grammar?topic=${grammar.id}`
            : `/grammar?q=${encodeURIComponent(seed.title)}`
          : a.appLink,
      lessonDraft: a.lessonDraft
        ? { ...a.lessonDraft, theme: seed.title, instructions: seed.guidance }
        : undefined,
    } as DayActivity;
  });
}
