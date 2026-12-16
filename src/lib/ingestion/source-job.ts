// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { compileGenerationRecipe, readGenerationResult } from "@/lib/generation/engine";
import { LINK_SOURCE_RECIPE, linkSourceRecipe, type LinkSourceResult } from "@/lib/generation/recipes/link-source";
import { enqueueGenerationJob, readTelemetry } from "@/lib/generation/runner/jobs";
import { createGenerationWorker, type GenerationWorker, type GenerationRecipes } from "@/lib/generation/runner/worker";
import type { ResolvedSource, SourceInput } from "./sources";

/** A link import should finish well inside this: yt-dlp is the slow part. */
const SOURCE_DEADLINE_MS = 7 * 60_000;
const POLL_MS = 100;

type SourceWorker = { recipes: GenerationRecipes; worker: GenerationWorker | null };
const globalWorker = globalThis as typeof globalThis & { frenchprepSourceWorker?: SourceWorker };

/** The source recipe makes no model call, so it has its own small worker: the app's one is
 * left off when `FRENCHPREP_BLOCK_AI=1`, and this must still run. Kept on globalThis so a dev
 * reload or a second route bundle can't start two. */
function ensureSourceWorker() {
  const state = (globalWorker.frenchprepSourceWorker ??= { recipes: new Map(), worker: null });
  if (!state.recipes.size) state.recipes.set(LINK_SOURCE_RECIPE, compileGenerationRecipe(linkSourceRecipe));
  state.worker ??= createGenerationWorker({ recipes: state.recipes, pollMs: POLL_MS });
}

/** For tests: stops the worker so the process can exit. */
export async function closeSourceWorker() {
  const state = globalWorker.frenchprepSourceWorker;
  if (!state?.worker) return;
  const { worker } = state;
  state.worker = null;
  await worker.close();
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Resolves a source in a job and waits for it. The fetch and yt-dlp run in the worker, never in
 * the caller's request, and can be stopped. A source that can't be used throws the same
 * sentence the direct path would have.
 */
export async function resolveSourceInJob(input: SourceInput): Promise<ResolvedSource> {
  ensureSourceWorker();
  const id = await enqueueGenerationJob({
    owner: "app",
    recipe: LINK_SOURCE_RECIPE,
    provider: "none",
    input,
    deadlineMs: SOURCE_DEADLINE_MS,
  });
  for (;;) {
    const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
    if (row.status === "completed") {
      const result = await readGenerationResult(id);
      const value = result?.value as LinkSourceResult | undefined;
      if (!value?.source) throw new Error("L’importation n’a pas abouti. Réessayez.");
      return value.source;
    }
    if (row.status === "failed") {
      const { error } = readTelemetry(row.telemetryJson);
      throw new Error(error?.message || "L’importation n’a pas abouti. Réessayez.");
    }
    if (row.status === "stopped") throw new Error("L’importation a été arrêtée.");
    await sleep(POLL_MS);
  }
}
