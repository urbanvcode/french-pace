/** Per-recipe switch between the existing generation paths and the new engine.
 * Every recipe stays on "legacy" until it passes its gate in docs/overhaul/PLAN.md and the user moves it.
 * Moved: `link-lesson` (user, 2026-11-07, chunk 7.7); `exam-comprehension`, `exam-listening` and
 * `exam-expression` (user, 2026-11-11, on the 13.5 and 13.6 numbers). */
export const generationRecipes = [
  "listening",
  "reading",
  "writing",
  "speaking",
  "lesson-reading",
  "lesson-writing",
  "lesson-speaking",
  "link-lesson",
  "quiz",
  "answer-analysis",
  "exam-comprehension",
  /** Exam listening (13.5): its own switch, so reading can move while listening stays (manager, 2026-11-11). */
  "exam-listening",
  "exam-expression",
  "word-card",
] as const;
export type GenerationRecipe = (typeof generationRecipes)[number];

export const generationEngines = ["legacy", "v2"] as const;
export type GenerationEngine = (typeof generationEngines)[number];

const defaultEngines: Record<GenerationRecipe, GenerationEngine> = {
  listening: "legacy",
  reading: "legacy",
  writing: "legacy",
  speaking: "legacy",
  "lesson-reading": "legacy",
  "lesson-writing": "legacy",
  "lesson-speaking": "legacy",
  "link-lesson": "v2",
  quiz: "legacy",
  "answer-analysis": "legacy",
  "exam-comprehension": "v2",
  "exam-listening": "v2",
  "exam-expression": "v2",
  "word-card": "legacy",
};

/** The skills whose activities have a recipe. Grammar and vocabulary have their own paths. */
export const activityEngineSkills = ["reading", "writing", "speaking", "listening"] as const;
export const anyActivityOnEngine = (env: Record<string, string | undefined> = process.env) =>
  activityEngineSkills.some((skill) => engineFor(skill, env) === "v2");

/** `lesson-*` are the creator's own routes (6.7), apart from the activity flags above: moving one
 * changes only what « Créer » makes for that skill. */

/** FRENCHPREP_ENGINE_LISTENING=v2 tries one recipe without changing the default, and FRENCHPREP_ENGINE_LINK_LESSON=legacy goes back. */
export function engineFlagName(recipe: GenerationRecipe) {
  return `FRENCHPREP_ENGINE_${recipe.toUpperCase().replaceAll("-", "_")}`;
}

export function engineFor(
  recipe: GenerationRecipe,
  env: Record<string, string | undefined> = process.env,
): GenerationEngine {
  const override = env[engineFlagName(recipe)];
  return override === "legacy" || override === "v2"
    ? override
    : defaultEngines[recipe];
}
