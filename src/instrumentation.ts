export async function register() {
  // Next calls this in every runtime and drops this branch from edge bundles.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { bootGenerationWorker } = await import("./lib/generation/runner/worker");
      // Not awaited beyond this call: the worker must never hold up the server starting.
      bootGenerationWorker();
    } catch (error) {
      console.error("Generation worker didn't start:", error);
    }
  }
}
