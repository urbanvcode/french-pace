// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export async function register() {
  // Next calls this in every runtime and drops this branch from edge bundles.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { anyActivityOnEngine, engineFor } = await import("./lib/generation/flags");
      if (engineFor("word-card") === "v2") (await import("./lib/server/word-engine-jobs")).ensureWordEngine();
      // Analyses a restart left unfinished carry on. A page opening never starts one.
      if (engineFor("answer-analysis") === "v2") (await import("./lib/server/quiz-diagnosis")).ensureAnswerAnalysisEngine();
      // Activity jobs a restart left unfinished carry on.
      // Speaking with Codex makes jobs without its flag: one left unfinished carries on after a restart.
      if (anyActivityOnEngine() || process.env.FRENCHPREP_ENGINE_SPEAKING !== "legacy") (await import("./lib/server/activity-engine")).ensureActivityEngine();
      const { bootGenerationWorker } = await import("./lib/generation/runner/worker");
      // Not awaited beyond this call: the worker must never hold up the server starting.
      bootGenerationWorker();
    } catch (error) {
      console.error("Generation worker didn't start:", error);
    }
  }
}
