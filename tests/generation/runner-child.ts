// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Real worker processes for tests/generation-runner.test.ts. Only the parent test starts these.
import { appendFileSync } from "node:fs";
import { claimNextJob } from "../../src/lib/generation/runner/jobs";
import {
  bootGenerationWorker,
  createGenerationWorker,
  registerGenerationRecipe,
  type GenerationRecipeRun,
} from "../../src/lib/generation/runner/worker";

const [mode, argument] = process.argv.slice(2);

/** Logs each part's run, so the parent can see exactly what ran and when. */
const recipe = (hangOn?: string): GenerationRecipeRun => async ({ input, part }) => {
  const { keys, log } = input as { keys: string[]; log: string };
  for (const key of keys)
    await part(key, { key }, async () => {
      appendFileSync(log, `${key} ${Date.now()}\n`);
      if (key === hangOn) await new Promise(() => {});
      return `done ${key}`;
    });
};

async function main() {
  if (mode === "race") {
    // Both children start claiming at the same moment and take everything they can.
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(argument) - Date.now())));
    const claimed: string[] = [];
    for (let job; (job = await claimNextJob(["race"], `token-${process.pid}`, 60_000)); ) claimed.push(job.id);
    console.log(JSON.stringify(claimed));
    process.exit(0);
  }
  if (mode === "first-run") {
    createGenerationWorker({
      recipes: new Map([["kill", recipe(argument)]]),
      leaseMs: 3_000,
      heartbeatMs: 500,
      pollMs: 100,
    });
  } else if (mode === "boot") {
    // Goes through the same start-up path as the app, with default timings.
    registerGenerationRecipe("kill", recipe());
    if (!bootGenerationWorker()) throw new Error("The worker didn't boot.");
  } else throw new Error(`Unknown mode ${mode}`);
  // The worker's own timers don't keep a process alive; the parent ends this one.
  setInterval(() => {}, 1_000);
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
