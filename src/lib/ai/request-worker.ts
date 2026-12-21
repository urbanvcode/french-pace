// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { requestLocalRoute } from "./local-route-request";
import { isAIFeature } from "./features";
import { isTransientDbError } from "../generation/runner/db-retry";
import { MAX_TIMER_MS, RunnerInterrupt } from "../generation/runner/jobs";
import { createGenerationWorker, type GenerationJobContext } from "../generation/runner/worker";
import {
  EARLIER_RUN_WAIT_MS,
  REQUEST_PART,
  REQUEST_RECIPE,
  failInterruptedRequestJobs,
  patchRequestJob,
  requestTelemetry,
  type RequestSeed,
} from "./request-jobs";
import { gate, noSavedReply } from "./request-calls";
import { runtime, sleep, terminal } from "./request-scope";

/** Where the finished result opens, and the error a refused reply carries. */
export function readReply(seed: RequestSeed, response: Response, body: string) {
  let href: string | undefined;
  let error: string | undefined;
  try {
    const data = JSON.parse(body);
    if (data.word?.id)
      href = `/vocabulary?mode=dictionary&view=collection&open=${encodeURIComponent(data.word.id)}`;
    else if (seed.path.startsWith("/api/grammar-lab/studio/") && typeof data.href === "string" && data.href.startsWith("/grammar?"))
      href = data.href;
    else if (seed.path.includes("/grammar-lab") && data.id)
      href = typeof data.href === "string" && data.href.startsWith("/grammar-lab/")
        ? data.href
        : `/grammar-lab/${encodeURIComponent(data.id)}`;
    else if (seed.path.includes("/grammar") && data.id)
      href = `/grammar/${encodeURIComponent(data.id)}`;
    else if (seed.path.includes("/analyze") && data.id)
      href = `/study/${encodeURIComponent(data.id)}`;
    else if (seed.path.includes("/quiz") && JSON.parse(seed.body).lessonId)
      href = `/study/${encodeURIComponent(JSON.parse(seed.body).lessonId)}`;
    else if (seed.path === "/api/writing/free" && data.id)
      href = `/text-analysis?mode=writing&submission=${encodeURIComponent(data.id)}`;
    else if (["/api/reading/generate", "/api/daily-french/generate"].includes(seed.path) && data.id)
      href = `/${seed.path.includes("reading") ? "study" : "daily-french"}/${encodeURIComponent(data.id)}`;
    // An activity's job already holds the address of its own activity (describeAIJob).
    else if (seed.path.startsWith("/api/scheduled-activities")) href = undefined;
    else if (seed.path.includes("/schedule")) href = "/schedule";
    else if (
      seed.path.includes("/vocabulary") &&
      seed.path !== "/api/vocabulary/context"
    )
      href = "/vocabulary";
    // Routes on version 2 (the tutor) send `{ error: { code, message } }`, not a string: saving it
    // as is wrote « [object Object] » into the job (14.2c, a real outage).
    const refused =
      typeof data.error === "string"
        ? data.error
        : typeof data.error?.message === "string"
          ? data.error.message
          : "";
    if (!response.ok) error = refused || "Génération interrompue.";
  } catch {}
  return { href, error };
}
/** Runs what is waiting, and returns when all of it has ended. */
export async function runAIQueue(origin: string) {
  runtime.origin = origin;
  const worker = await requestWorker();
  await worker.wake();
  await Promise.all([...worker.running.values()]);
}
/** The worker of `withAIQueue` jobs, apart from the engine's so that long engine jobs don't
 * hold up a learner's short requests. Each has `maxConcurrent` jobs, as before Q.1, and the
 * gateway holds every call of both to the one limit. It has no timer: the app wakes it. */
export function requestWorker() {
  // Replaced on each load, so a development reload runs the current code.
  runtime.recipes!.set(REQUEST_RECIPE, runRequestJob);
  return (runtime.worker ??= failInterruptedRequestJobs([...runtime.controllers.keys()])
    .then(() =>
      createGenerationWorker({
        recipes: runtime.recipes,
        pollMs: MAX_TIMER_MS,
        wakeWhenFree: true,
        sweepUnknownRecipes: false,
        // A request can make paid calls and writes no saved part can stand in for, so it only
        // ever reruns when the learner asks.
        takeOver: false,
      }),
    )
    .catch((error) => {
      runtime.worker = undefined;
      throw error;
    }));
}
/** The one part of a request job: its route, or a saved direct call. */
async function runRequestJob(context: GenerationJobContext) {
  const { jobId } = context;
  const seed = context.input as RequestSeed;
  await context.part(REQUEST_PART, { path: seed.path, method: seed.method, body: seed.body }, async (signal) => {
    const controller = new AbortController();
    const stop = () => controller.abort();
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
    runtime.controllers.set(jobId, controller);
    runtime.leases!.set(jobId, context.leaseToken);
    // A handler left from a run that was stopped must not be taken for this run's.
    const handler = runtime.handlers.get(jobId);
    let routeEnded!: () => void;
    const thisRoute = new Promise<void>((resolve) => (routeEnded = resolve));
    const earlierRoute = runtime.routeRuns!.get(jobId);
    runtime.routeRuns!.set(jobId, thisRoute);
    try {
      // After a Retry, the stopped run's code may still be finishing its own writes.
      if (earlierRoute) await Promise.race([earlierRoute, sleep(EARLIER_RUN_WAIT_MS)]);
      signal.throwIfAborted();
      // A job resumed after a pause keeps the time it started.
      const before = await db.generationJob.findUnique({ where: { id: jobId } });
      if (before && !requestTelemetry(before).runStartedAt)
        await patchRequestJob(jobId, { runStartedAt: Date.now() }, context.leaseToken);
      const response = await requestResponse(jobId, seed, controller, context.leaseToken);
      const body = await response.text();
      signal.throwIfAborted();
      const { href, error } = readReply(seed, response, body);
      const saved = await patchRequestJob(
        jobId,
        {
          response: body,
          responseStatus: response.status,
          ...(href ? { href } : {}),
          finishedAt: new Date().toISOString(),
        },
        context.leaseToken,
      );
      if (!saved) throw new RunnerInterrupt("lease-lost");
      if (!response.ok) throw new Error(error || "Génération interrompue.");
      return { status: response.status };
    } finally {
      signal.removeEventListener("abort", stop);
      if (runtime.controllers.get(jobId) === controller) {
        runtime.controllers.delete(jobId);
        runtime.leases!.delete(jobId);
      }
      if (handler && runtime.handlers.get(jobId) === handler) runtime.handlers.delete(jobId);
      if (runtime.routeRuns!.get(jobId) === thisRoute) runtime.routeRuns!.delete(jobId);
      routeEnded();
    }
  });
}
async function requestResponse(id: string, seed: RequestSeed, controller: AbortController, lease: string) {
  if (seed.method === "DIRECT") {
    const input = JSON.parse(seed.body);
    const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
    // A job that has failed before is only ever finished from its saved reply.
    const replayOnly = !!requestTelemetry(job).attempts?.length;
    if (typeof input.prompt !== "string") throw noSavedReply();
    const { generate } = await import("./client");
    const output = await runtime.scopes.run(
      { id, cursor: 0, controller, background: true, replayOnly, lease },
      () =>
        generate(input.provider, input.prompt, {
          ...input.options,
          // Calls saved before they were named have none.
          feature: isAIFeature(input.feature) ? input.feature : "unnamed-saved-call",
        }),
    );
    return Response.json({ result: output });
  }
  const handler = runtime.handlers.get(id);
  if (handler)
    return runtime.scopes.run({ id, cursor: 0, controller, lease }, async () => {
      await gate(runtime.scopes.getStore()!);
      return handler();
    });
  // Stored targets are relative local API paths, never arbitrary remote URLs.
  if (!seed.path.startsWith("/api/") || seed.path.startsWith("//") || !runtime.origin)
    throw new Error("Cible de génération invalide.");
  return requestLocalRoute(new URL(seed.path, runtime.origin), {
    method: seed.method,
    headers: {
      "content-type": seed.contentType,
      "x-frenchprep-ai-job": id,
      "x-frenchprep-ai-token": runtime.token,
    },
    body: seed.body,
    signal: controller.signal,
  });
}
const wakeWorker = () =>
  void requestWorker()
    .then((worker) => worker.wake())
    .catch(console.error);
/** Wakes the worker, then waits for the job and answers with its reply. */
export async function awaitRequestReply(jobId: string) {
  wakeWorker();
  for (let polls = 1; ; polls++) {
    // The worker has no timer, and a check that failed isn't repeated by itself. This
    // request is what someone is waiting on, so it asks again every few seconds.
    if (polls % 20 === 0) wakeWorker();
    // A read that lost its wait for the lock says nothing about the job.
    const row = await db.generationJob.findUniqueOrThrow({ where: { id: jobId } }).catch((error) => {
      if (isTransientDbError(error)) return null;
      throw error;
    });
    if (!row) {
      await sleep(250);
      continue;
    }
    const telemetry = requestTelemetry(row);
    if (["stopped", "deleted"].includes(row.status))
      return Response.json({ error: "Génération arrêtée." }, { status: 409 });
    if (terminal.includes(row.status))
      return new Response(
        telemetry.response ||
          JSON.stringify({
            error:
              telemetry.error?.message ||
              "Génération interrompue. Réessayez depuis la file.",
          }),
        {
          status:
            telemetry.responseStatus || (row.status === "completed" ? 200 : 400),
          headers: { "content-type": "application/json" },
        },
      );
    await sleep(250);
  }
}
