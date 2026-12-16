// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { compileGenerationRecipe } from "../engine";
import { createGenerationWorker, type GenerationRecipes, type GenerationWorker } from "../runner/worker";
import { TEST_RECIPE, TEST_RECIPE_FAIL_ONCE, testRecipes, testStages } from "./test-recipe";

export type ApiStage = { key: string; label: string };
export type ApiRecipe = {
  /** Strict: unknown fields are rejected, so callers can't smuggle options in. */
  input: z.ZodType<{ label?: string }>;
  stages: ApiStage[];
  /** What the learner sees as the job's name. */
  title(input: { label?: string }): string;
  /** Where the recipe's worker lives. */
  source: "app" | "test";
};

/** Who may start what: this is a single-learner local app with no accounts, so any caller
 * of the API may start any recipe in this list, and every job is owned by "app". Anything
 * not in the list can't be started. Real recipes (Stages 5 and 6) get added here, one
 * entry each, together with the code that registers them with the runner. */
export const OWNER = "app";

const labelInput = z.object({ label: z.string().trim().min(1).max(60).optional() }).strict();
const forTests = (title: string): ApiRecipe => ({
  input: labelInput,
  stages: [...testStages, { key: "assemble", label: "Assemblage" }],
  title: (input) => input.label ?? title,
  source: "test",
});

/** The fake recipes exist only in a test process that also asks for them. A normal run
 * has neither variable, so they can't be started and aren't listed. */
export const testRecipesEnabled = (env: Record<string, string | undefined> = process.env) =>
  env.FRENCHPREP_TEST_MODE === "1" && env.FRENCHPREP_GENERATION_TEST_RECIPES === "1";

export function apiRecipes(env?: Record<string, string | undefined>): Record<string, ApiRecipe> {
  return testRecipesEnabled(env)
    ? {
        [TEST_RECIPE]: forTests("Génération de test"),
        [TEST_RECIPE_FAIL_ONCE]: forTests("Génération de test (échec unique)"),
      }
    : {};
}

type TestWorker = { recipes: GenerationRecipes; worker: GenerationWorker | null };
const globalTest = globalThis as typeof globalThis & { frenchprepTestRecipeWorker?: TestWorker };

/** Makes sure something is running the recipes the API can start. The app's own worker
 * is booted by `instrumentation.ts` and kept on globalThis; the test recipes get a second,
 * separate worker with its own recipe map, also kept on globalThis, so a dev reload or a
 * second route bundle can't start two. */
export async function ensureWorkers() {
  if (!testRecipesEnabled()) return;
  const test = (globalTest.frenchprepTestRecipeWorker ??= { recipes: new Map(), worker: null });
  if (!test.recipes.size)
    for (const recipe of testRecipes) test.recipes.set(recipe.name, compileGenerationRecipe(recipe));
  // The browser run sets FRENCHPREP_BLOCK_AI to keep real model calls out; these make none.
  test.worker ??= createGenerationWorker({ recipes: test.recipes, pollMs: 150 });
}
