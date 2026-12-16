// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Started only by the isolated fake-provider test. No real AI or network calls.
import { compileGenerationRecipe } from "../../src/lib/generation/engine";
import type { GenerationProvider } from "../../src/lib/generation/providers/types";
import { createGenerationWorker } from "../../src/lib/generation/runner/worker";

const provider = {
  id: "codex-cli",
  async complete() {
    process.stdout.write("called\n");
    return new Promise(() => {});
  },
} as unknown as GenerationProvider;

const run = compileGenerationRecipe({
  name: "call-process-death",
  provider,
  parts: [
    {
      key: "a",
      run: async ({ complete }) =>
        (await complete({ prompt: "request 0" })).text,
    },
  ],
  assemble: { run: async ({ outputs }) => outputs },
});
createGenerationWorker({
  recipes: new Map([["call-process-death", run]]),
  leaseMs: 500,
  heartbeatMs: 80,
  pollMs: 20,
});
setInterval(() => {}, 1_000);
