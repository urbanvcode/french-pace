/** Per-recipe switch between the existing generation paths and the new engine.
 * Every recipe stays on "legacy" until it passes its gate in docs/overhaul/PLAN.md. */
export const generationRecipes = [
  "listening",
  "reading",
  "writing",
  "speaking",
  "link-lesson",
  "quiz",
  "answer-analysis",
  "exam-comprehension",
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
  "link-lesson": "legacy",
  quiz: "legacy",
  "answer-analysis": "legacy",
  "exam-comprehension": "legacy",
  "exam-expression": "legacy",
  "word-card": "legacy",
};

/** FRENCHPREP_ENGINE_LINK_LESSON=v2 tries one recipe without changing the default. */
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
