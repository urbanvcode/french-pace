import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { isAutomaticProvider } from "./automatic-providers";
import { savedAIProvider } from "../server/ai-provider-setting";
import { stopActivityJobs } from "../server/activity-jobs";
import { clearOldRows, endedOldRows, listOldRows } from "./old-queue-rows";
import {
  REQUEST_RECIPES,
  activeRequestJob,
  changeRequestJobs,
  createRequestJob,
  isRequestJob,
  requestJobView,
  requestSeed,
  requestTelemetry,
  type AIQueueJob,
  type RequestAction,
  type RequestSeed,
} from "./request-jobs";
import { gate } from "./request-calls";
import { changeQueueSettings } from "./request-settings";
import { runtime } from "./request-scope";
import { awaitRequestReply } from "./request-worker";

/** The app's way in to AI jobs: `withAIQueue` on its routes, and one list and control path for
 * the bar. A job's calls are in `request-calls.ts`, its worker in `request-worker.ts`. */
export type { AIQueueJob } from "./request-jobs";
export {
  abortError,
  aiQueueSignal,
  aiQueueStopAllCount,
  aiQueueStopSignal,
  withWordQueueOwner,
} from "./request-scope";
export { queueSettings, setQueueAutoClose, setQueueConcurrency } from "./request-settings";
export { aiQueueRowHeld, checkpointGroup, queuedGeneration, reportAIQueueStage, runAIJob } from "./request-calls";
export { runAIQueue } from "./request-worker";

export async function listAIQueueJobs(): Promise<AIQueueJob[]> {
  const [old, jobs] = await Promise.all([
    listOldRows(),
    db.generationJob.findMany({
      where: { recipe: { in: REQUEST_RECIPES }, status: { not: "deleted" } },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return [...old, ...jobs.map(requestJobView)].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
export async function enqueueAIRequest(seed: RequestSeed, label: string) {
  // Only concurrent identical requests are coalesced. Completed requests are never silently reused.
  const reference = createHash("sha256")
    .update(JSON.stringify(seed))
    .digest("hex");
  const pending = runtime.enqueues.get(reference);
  if (pending) return pending;
  const created = createRequest(seed, label, reference).finally(() =>
    runtime.enqueues.delete(reference),
  );
  runtime.enqueues.set(reference, created);
  return created;
}
async function createRequest(seed: RequestSeed, label: string, reference: string) {
  const existing = await activeRequestJob(reference);
  if (existing) return existing;
  const id = await createRequestJob(seed, label, { reference });
  if (seed.owner) {
    const owner = await db.practiceSession.findUnique({
      where: { id: seed.owner },
    });
    if (owner?.status === "paused") await changeAIQueue("pause", id);
    else if (
      owner &&
      ["stopped", "dismissed", "cancelled"].includes(owner.status)
    )
      await changeAIQueue("stop", id);
  }
  return id;
}
/** Of the old rows, only « Effacer » does anything: nothing runs them any more. */
export async function changeAIQueue(action: RequestAction, id?: string) {
  if (action === "stop" && !id) runtime.stopAllCount++;
  if (!id && (action === "stop" || action === "delete")) await stopActivityJobs();
  if (!id && action === "delete") await changeQueueSettings({ paused: false });
  if (!id && (action === "pause" || action === "resume"))
    await changeQueueSettings({ paused: action === "pause" });
  if (!id || isRequestJob(id))
    await changeRequestJobs(action, id, {
      isRunning: (job) => runtime.controllers.has(job),
      abort: (job) => runtime.controllers.get(job)?.abort(),
      forgetHandler: (job) => runtime.handlers.delete(job),
    });
  if (action === "delete" && !(id && isRequestJob(id))) await clearOldRows(id);
}
export async function changeOwnerAIJobs(owner: string, action: RequestAction) {
  const rows = await listAIQueueJobs();
  for (const row of rows.filter((item) => item.owner === owner))
    await changeAIQueue(action, row.id);
}
/** How the AI requests of these owners ended, the newest first. */
export async function endedOwnedAIRequests(owners: string[]) {
  const ended = ["completed", "failed", "stopped"];
  const [old, jobs] = await Promise.all([
    endedOldRows(),
    db.generationJob.findMany({ where: { recipe: { in: REQUEST_RECIPES }, owner: { in: owners }, status: { in: ended } } }),
  ]);
  return [
    ...old,
    ...jobs.map((job) => {
      const telemetry = requestTelemetry(job);
      return { owner: requestSeed(job).owner, status: job.status, createdAt: job.createdAt, response: telemetry.response, error: telemetry.error?.message };
    }),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
type Handler<A extends unknown[]> = (
  request: Request,
  ...args: A
) => Promise<Response>;
export function withAIQueue<A extends unknown[]>(
  label: string,
  handler: Handler<A>,
): Handler<A> {
  return async (request, ...args) => {
    if (runtime.scopes.getStore()) return handler(request, ...args);
    const id = request.headers.get("x-frenchprep-ai-job");
    if (id && request.headers.get("x-frenchprep-ai-token") === runtime.token) {
      const controller = runtime.controllers.get(id);
      if (!controller || controller.signal.aborted)
        return Response.json({ error: "Génération arrêtée." }, { status: 409 });
      return runtime.scopes.run({ id, cursor: 0, controller, lease: runtime.leases!.get(id) }, async () => {
        try {
          await gate(runtime.scopes.getStore()!);
          return await handler(request, ...args);
        } catch (error) {
          return Response.json(
            { error: error instanceof Error ? error.message : "Génération impossible." },
            { status: 409 },
          );
        }
      });
    }
    let body = await request.clone().text();
    // Manual exchanges, saved reads and edits must remain immediate.
    let input: Record<string, unknown>;
    try {
      input = JSON.parse(body);
    } catch {
      return handler(request, ...args);
    }
    if (
      input.provider === "manual" ||
      (input.cacheOnly === true && new URL(request.url).pathname === "/api/lookup") ||
      input.response ||
      input.aiResponse ||
      ["save", "resource", "repeat"].includes(String(input.action))
    )
      return handler(request, ...args);
    if (body.length > 2_000_000)
      return Response.json({ error: "Request too large." }, { status: 413 });
    // Freeze the shared choice before enqueueing. Restarts and retries replay this
    // body, so a later settings change cannot switch an existing job's account.
    if (isAutomaticProvider(input.provider)) {
      input.provider = (await savedAIProvider()) || input.provider;
      body = JSON.stringify(input);
    }
    const url = new URL(request.url);
    const contentType = request.headers.get("content-type") || "application/json";
    const jobId = await enqueueAIRequest(
      { path: url.pathname + url.search, method: request.method, body, contentType, owner: runtime.owners.getStore() },
      label,
    );
    runtime.handlers.set(jobId, () =>
      handler(new Request(request.url, { method: request.method, headers: { "content-type": contentType }, body }), ...args),
    );
    runtime.origin = url.origin;
    return awaitRequestReply(jobId);
  };
}
