// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { GenerationRecipe } from "../engine";

/** Recipes that make no model call, so the job API and its progress display can be tested
 * end to end. They are only reachable when the test setup turns them on; see
 * `testRecipesEnabled` in `recipes.ts`. Parts can't read the job's input (the engine only
 * passes dependency outputs), so each scenario is its own fixed recipe. */
export const TEST_RECIPE = "test.stream";
export const TEST_RECIPE_FAIL_ONCE = "test.stream-fail-once";
const DEFAULT_PART_MS = 900;
/** The browser run slows the parts down so a screenshot can catch a job mid-way. */
const partMs = () => Number(process.env.FRENCHPREP_TEST_RECIPE_PART_MS) || DEFAULT_PART_MS;

const state = globalThis as typeof globalThis & { frenchprepTestRecipeFailures?: number };
/** For tests: lets the fail-once recipe fail again. */
export const resetTestRecipeFailures = () => {
  state.frenchprepTestRecipeFailures = 0;
};

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), reject(signal.reason)), { once: true });
  });

const noModel = {
  complete: async () => {
    throw new Error("The test recipe makes no model call.");
  },
} as unknown as NonNullable<GenerationRecipe["provider"]>;

export const testStages = [
  { key: "outline", label: "Plan" },
  { key: "draft", label: "Rédaction" },
  { key: "closing", label: "Conclusion" },
];

function build(name: string, failFirstDraft: boolean): GenerationRecipe {
  return {
    name,
    provider: noModel,
    parts: [
      { key: "outline", run: async () => ({ title: "Brouillon de test", sections: ["Début", "Suite"] }) },
      {
        key: "draft",
        needs: ["outline"],
        async run({ signal }) {
          await sleep(partMs(), signal);
          if (failFirstDraft && !(state.frenchprepTestRecipeFailures ?? 0)) {
            state.frenchprepTestRecipeFailures = 1;
            // Raw detail on purpose: the API must never show it.
            throw new Error("internal failure in /srv/secret/path using model gpt-x");
          }
          return { text: "Premier paragraphe du texte de test." };
        },
      },
      {
        key: "closing",
        needs: ["draft"],
        async run({ signal }) {
          await sleep(partMs(), signal);
          return { text: "Conclusion du texte de test." };
        },
      },
    ],
    assemble: {
      async run({ outputs }) {
        const { outline, draft, closing } = outputs as Record<string, { title?: string; sections?: string[]; text?: string }>;
        return { title: outline.title, sections: outline.sections, body: draft.text, closing: closing.text };
      },
    },
  };
}

export const testRecipes = [build(TEST_RECIPE, false), build(TEST_RECIPE_FAIL_ONCE, true)];
