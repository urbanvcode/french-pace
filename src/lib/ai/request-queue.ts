import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import {
  savedWordContextResult,
  type WordContextResult,
} from "@/lib/word-context-result";
import { localGenerationStatus, withGenerationTracking } from "./local-cli";
import { requestLocalRoute } from "./local-route-request";
import { codexModelFor, codexReasoningFor, type GenerationTask } from "./generation-policy";
import { callAI, type AIPass } from "./gateway";
import { aiFeatureLabel, displayedQueueLabel, isAIFeature } from "./features";
import { isAutomaticProvider } from "./automatic-providers";
import { savedAIProvider } from "../server/ai-provider-setting";
import { stopActivityJobs } from "../server/activity-jobs";
import { isTransientDbError } from "../generation/runner/db-retry";
import { MAX_TIMER_MS, RunnerInterrupt } from "../generation/runner/jobs";
import {
  createGenerationWorker,
  type GenerationJobContext,
  type GenerationRecipes,
  type GenerationWorker,
} from "../generation/runner/worker";
import {
  EARLIER_RUN_WAIT_MS,
  REQUEST_PART,
  REQUEST_RECIPE,
  REQUEST_RECIPES,
  activeRequestJob,
  changeRequestJobs,
  createRequestJob,
  failInterruptedRequestJobs,
  isRequestJob,
  mayStartRequestCall,
  patchRequestJob,
  requestCheckpoints,
  requestSeed,
  requestTelemetry,
  retryNeedsFreshBlock,
  saveRequestCheckpoint,
  settleDirectJob,
  type RequestMeta,
  type RequestSeed,
} from "./request-jobs";

/** Rows from before Q.1. Nothing creates these now: they stay readable and retryable until
 * Q.2. New work is a `GenerationJob`, see `request-jobs.ts`. */
const kind = "ai_request_queue";
const settingId = "ai-queue-settings";
type Seed = RequestSeed;
type Meta = {
  label: string;
  provider?: string;
  startedAt?: number;
  error?: string;
  response?: string;
  responseStatus?: number;
  model?: string;
  reasoning?: string;
  href?: string;
  /** Earlier failed or stopped attempts, kept when a row is retried. */
  attempts?: { at: string; status: string; error?: string; responseStatus?: number }[];
  /** What the row was before « Effacer » hid it. */
  clearedFrom?: string;
  clearedAt?: string;
};
export type AIQueueJob = Meta & {
  contextResult?: WordContextResult;
  id: string;
  status: string;
  createdAt: string;
  owner?: string;
};
// Background preparation (no learner request behind it) yields the provider to learner jobs.
type Scope = {
  id: string;
  cursor: number;
  controller: AbortController;
  background?: boolean;
  /** First call slot of the validated block in progress (see checkpointGroup). */
  group?: number;
  /** How many calls with each request hash this run has made. */
  seen?: Map<string, number>;
  /** Checkpoints this run saved itself, which are not earlier results to replay. */
  written?: Set<string>;
  /** Only saved replies may be used: a call with none fails instead of reaching the provider. */
  replayOnly?: boolean;
  /** This run's claim on its job. A job with no worker behind it has none. */
  lease?: string;
};
type Runtime = {
  token: string;
  scopes: AsyncLocalStorage<Scope>;
  owners: AsyncLocalStorage<string>;
  running: Map<string, Promise<void>>;
  controllers: Map<string, AbortController>;
  handlers: Map<string, () => Promise<Response>>;
  enqueues: Map<string, Promise<string>>;
  initialized: boolean;
  /** How many times « Stop all » has been used since the server started. */
  stopAllCount: number;
  /** Where a retried job reaches its route, once no caller is holding it. */
  origin?: string;
  worker?: Promise<GenerationWorker>;
  recipes?: GenerationRecipes;
  leases?: Map<string, string>;
  /** Calls sent and not yet answered, by job and request. A stopped call may still answer. */
  callsOut?: Map<string, Set<{ scope: Scope; done: Promise<void> }>>;
  /** Each job's route code still running, even after its run was stopped. */
  routeRuns?: Map<string, Promise<void>>;
};
const globalQueue = globalThis as typeof globalThis & {
  frenchprepAIQueue?: Runtime;
};
const runtime: Runtime = (globalQueue.frenchprepAIQueue ??= {
  token: randomUUID(),
  scopes: new AsyncLocalStorage(),
  owners: new AsyncLocalStorage(),
  running: new Map(),
  controllers: new Map(),
  handlers: new Map(),
  enqueues: new Map(),
  initialized: false,
  stopAllCount: 0,
});
// Development hot reload retains the worker and controllers across module revisions.
runtime.enqueues ??= new Map();
runtime.handlers ??= new Map();
runtime.controllers ??= new Map();
runtime.running ??= new Map();
runtime.scopes ??= new AsyncLocalStorage();
runtime.owners ??= new AsyncLocalStorage();
runtime.token ??= randomUUID();
runtime.initialized ??= false;
runtime.stopAllCount ??= 0;
runtime.recipes ??= new Map();
runtime.leases ??= new Map();
runtime.callsOut ??= new Map();
runtime.routeRuns ??= new Map();
const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
const parse = <T>(value: string | null): T => JSON.parse(value || "{}");
const terminal = ["completed", "failed", "stopped", "deleted"];
/** A retried background row has no caller waiting for a new reply, so it never pays for one. */
const noSavedReply = () =>
  new Error(
    "Cette requête n’a pas de réponse enregistrée et ne peut pas être relancée seule. Relancez l’opération qui l’a créée.",
  );
export const abortError = () =>
  Object.assign(new Error("Génération arrêtée."), { name: "AbortError" });
/** Stop on the queue row this code runs under, for work that waits on something else. */
export const aiQueueStopSignal = () => runtime.scopes.getStore()?.controller.signal;
/** For work that waits on something else: whether the row it runs under was paused. */
export async function aiQueueRowHeld() {
  const scope = runtime.scopes.getStore();
  if (!scope) return false;
  const row = await jobState(scope.id);
  if (row?.status === "pausing") await settlePause(scope.id);
  return row?.status === "pausing" || row?.status === "paused";
}
/** Status and owner of a job or an old row. */
async function jobState(id: string) {
  if (isRequestJob(id)) {
    const job = await db.generationJob.findUnique({ where: { id } });
    return job && { status: job.status, owner: requestSeed(job).owner, leaseToken: job.leaseToken };
  }
  const row = await db.practiceSession.findUnique({ where: { id } });
  return row && { status: row.status, owner: parse<Seed>(row.questionsJson).owner, leaseToken: null };
}
function settlePause(id: string) {
  const where = { id, status: "pausing" };
  const data = { status: "paused" };
  return isRequestJob(id)
    ? db.generationJob.updateMany({ where, data })
    : db.practiceSession.updateMany({ where, data });
}
export const withWordQueueOwner = <T>(id: string, fn: () => Promise<T>) =>
  runtime.owners.run(id, fn);
export async function queueSettings() {
  const row = await db.practiceSession.findUnique({ where: { id: settingId } });
  const saved = parse<{ paused?: boolean; autoClose?: boolean; maxConcurrent?: number }>(row?.metaJson || null);
  return {
    paused: false,
    autoClose: false,
    ...saved,
    maxConcurrent: Number.isSafeInteger(saved.maxConcurrent) && saved.maxConcurrent! >= 1 ? saved.maxConcurrent! : 3,
  };
}
async function settings(update: { paused?: boolean; autoClose?: boolean; maxConcurrent?: number }) {
  const value = { ...(await queueSettings()), ...update };
  await db.practiceSession.upsert({
    where: { id: settingId },
    create: {
      id: settingId,
      kind: "ai_queue_settings",
      questionsJson: "{}",
      metaJson: JSON.stringify(value),
    },
    update: { metaJson: JSON.stringify(value) },
  });
}
export async function listAIQueueJobs(): Promise<AIQueueJob[]> {
  const [rows, jobs] = await Promise.all([
    db.practiceSession.findMany({
      where: { kind, status: { not: "deleted" } },
      orderBy: { createdAt: "asc" },
    }),
    db.generationJob.findMany({
      where: { recipe: { in: REQUEST_RECIPES }, status: { not: "deleted" } },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const old: AIQueueJob[] = rows.map((row) => {
    const { response: _response, ...meta } = parse<Meta>(row.metaJson);
    const seed = parse<Seed>(row.questionsJson);
    const contextResult =
      row.status === "completed"
        ? savedWordContextResult(seed.path, seed.body, _response)
        : undefined;
    return {
      ...meta,
      label: displayedQueueLabel(meta.label),
      // Context explanations are not vocabulary cards. Repair old generic links
      // while reading so already completed results also open in place.
      ...(seed.path === "/api/vocabulary/context" ? { href: undefined } : {}),
      contextResult,
      id: row.id,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      owner: seed.owner,
    };
  });
  return [...old, ...jobs.map(requestJobView)].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
/** Only what the app reads, not the request's text or its reply. */
function requestJobView(row: { id: string; status: string; createdAt: Date; telemetryJson: string }): AIQueueJob {
  const telemetry = requestTelemetry(row);
  const seed = requestSeed(row);
  const contextResult = row.status === "completed" ? savedWordContextResult(seed.path, seed.body, telemetry.response) : undefined;
  return {
    label: displayedQueueLabel(telemetry.label),
    provider: telemetry.provider,
    model: telemetry.model,
    reasoning: telemetry.reasoning,
    startedAt: telemetry.startedAt,
    responseStatus: telemetry.responseStatus,
    attempts: telemetry.attempts,
    error: telemetry.error?.message,
    // Context explanations open in place, not on the vocabulary page.
    href: seed.path === "/api/vocabulary/context" ? undefined : telemetry.href,
    contextResult,
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    owner: seed.owner,
  };
}
export async function enqueueAIRequest(seed: Seed, label: string) {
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
async function createRequest(seed: Seed, label: string, reference: string) {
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
/** Background loops compare this with the value they started at, to learn that « Stop all » was used. */
export const aiQueueStopAllCount = () => runtime.stopAllCount;
/** The stop signal of the queued request this code runs in, if any. */
export const aiQueueSignal = () => runtime.scopes.getStore()?.controller.signal;
export async function changeAIQueue(
  action: "stop" | "pause" | "resume" | "delete" | "retry",
  id?: string,
) {
  if (action === "stop" && !id) runtime.stopAllCount++;
  if (!id && (action === "stop" || action === "delete")) await stopActivityJobs();
  if (!id && action === "delete") await settings({ paused: false });
  if (!id && (action === "pause" || action === "resume"))
    await settings({ paused: action === "pause" });
  if (!id || isRequestJob(id))
    await changeRequestJobs(action, id, {
      isRunning: (job) => runtime.controllers.has(job),
      abort: (job) => runtime.controllers.get(job)?.abort(),
      forgetHandler: (job) => runtime.handlers.delete(job),
    });
  if (id && isRequestJob(id)) return;
  const rows = await db.practiceSession.findMany({
    where: { kind, ...(id ? { id } : { status: { not: "deleted" } }) },
  });
  for (const row of rows) {
    let status = row.status;
    if (action === "delete") status = "deleted";
    else if (action === "stop" && !terminal.includes(status))
      status = "stopped";
    else if (action === "pause" && ["queued", "processing"].includes(status))
      status = status === "processing" ? "pausing" : "paused";
    else if (action === "resume" && ["paused", "pausing"].includes(status))
      status = runtime.controllers.has(row.id) ? "processing" : "queued";
    else if (action === "retry" && ["failed", "stopped"].includes(status))
      status = "queued";
    if (status === row.status) continue;
    const meta = parse<Meta>(row.metaJson);
    const seed = parse<Seed>(row.questionsJson);
    if (action === "retry" && retryNeedsFreshBlock(seed, row.status, meta.error)) {
      // The rejected block would replay identically; accepted stages before it resume.
      await discardRejectedBlock(row.id);
    }
    if (action === "retry") {
      // Reload the route on retry instead of retaining an obsolete development handler.
      runtime.handlers.delete(row.id);
      // The usage and errors report reads this history, so a retry adds to it.
      meta.attempts = [
        ...(meta.attempts ?? []),
        {
          at: (row.completedAt ?? new Date()).toISOString(),
          status: row.status,
          ...(meta.error ? { error: meta.error } : {}),
          ...(meta.responseStatus ? { responseStatus: meta.responseStatus } : {}),
        },
      ];
      delete meta.error; delete meta.response; delete meta.responseStatus;
    }
    if (action === "delete") {
      meta.clearedFrom = row.status;
      meta.clearedAt = new Date().toISOString();
    }
    await db.practiceSession.updateMany({
      where: { id: row.id, status: row.status },
      data: { status, ...(status === "queued" ? { completedAt: null } : {}), ...(action === "retry" || action === "delete" ? {metaJson: JSON.stringify(meta)} : {}) },
    });
    if (status === "stopped" || status === "deleted")
      runtime.controllers.get(row.id)?.abort();
  }
}
/** Run one validated generation (all its attempts and nested repairs) as a block. */
export async function checkpointGroup<T>(run: () => Promise<T>): Promise<T> {
  const scope = runtime.scopes.getStore();
  if (!scope || scope.group !== undefined) return run();
  scope.group = scope.cursor;
  try {
    return await run();
  } finally {
    scope.group = undefined;
  }
}
/** Delete the checkpoints of the last block a job started, keeping earlier stages. */
async function discardRejectedBlock(id: string) {
  const rows = await db.practiceSession.findMany({
    where: { kind: "ai_queue_checkpoint", reference: id },
    select: { id: true, metaJson: true },
  });
  const slot = (row: { id: string }) =>
    Number(row.id.slice(id.length).match(/^-call-(\d+)-/)?.[1] ?? -1);
  const groups = rows
    .map((row) => parse<{ group?: number | null }>(row.metaJson).group)
    .filter((group): group is number => typeof group === "number");
  // Checkpoints from before blocks were recorded cannot be told apart.
  const start = groups.length ? Math.max(...groups) : -Infinity;
  await db.practiceSession.deleteMany({
    where: { id: { in: rows.filter((row) => slot(row) >= start).map((row) => row.id) } },
  });
}
export async function setQueueConcurrency(maxConcurrent: number) {
  if (!Number.isSafeInteger(maxConcurrent) || maxConcurrent < 1)
    throw new Error("Le nombre de requêtes simultanées doit être un entier positif.");
  await settings({ maxConcurrent });
}
export async function setQueueAutoClose(autoClose: boolean) {
  await settings({ autoClose });
}
export async function changeOwnerAIJobs(
  owner: string,
  action: "stop" | "pause" | "resume" | "delete" | "retry",
) {
  const rows = await listAIQueueJobs();
  for (const row of rows.filter((item) => item.owner === owner))
    await changeAIQueue(action, row.id);
}
/** How the AI requests of these owners ended, the newest first. */
export async function endedOwnedAIRequests(owners: string[]) {
  const ended = ["completed", "failed", "stopped"];
  const [rows, jobs] = await Promise.all([
    db.practiceSession.findMany({ where: { kind, status: { in: ended } } }),
    db.generationJob.findMany({ where: { recipe: { in: REQUEST_RECIPES }, owner: { in: owners }, status: { in: ended } } }),
  ]);
  return [
    ...rows.map((row) => {
      const meta = parse<Meta>(row.metaJson);
      return { owner: parse<Seed>(row.questionsJson).owner, status: row.status, createdAt: row.createdAt, response: meta.response, error: meta.error };
    }),
    ...jobs.map((job) => {
      const telemetry = requestTelemetry(job);
      return { owner: requestSeed(job).owner, status: job.status, createdAt: job.createdAt, response: telemetry.response, error: telemetry.error?.message };
    }),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
async function gate(scope: Scope, onHold?: () => void) {
  while (true) {
    const row = await jobState(scope.id);
    if (
      !row ||
      ["stopped", "deleted", "failed"].includes(row.status) ||
      scope.controller.signal.aborted ||
      // Another run holds the job now, as after a Retry.
      (scope.lease && row.leaseToken !== scope.lease)
    )
      throw abortError();
    const config = await queueSettings();
    const parent = row.owner
      ? await db.practiceSession.findUnique({ where: { id: row.owner } })
      : null;
    if (parent && ["stopped", "dismissed", "cancelled"].includes(parent.status))
      throw abortError();
    if (
      !config.paused &&
      parent?.status !== "paused" &&
      !["paused", "pausing"].includes(row.status)
    )
      return;
    onHold?.();
    if (row.status === "pausing") await settlePause(scope.id);
    await sleep(200);
  }
}
/** The queue's side of an AI call: its row, pause and stop, and saved replies. The call
 * limit and telemetry are the gateway's. A caller that hasn't entered the gateway is
 * sent through it unnamed; `tests/ai-gateway.test.ts` keeps the app's own calls named. */
export async function queuedGeneration<T extends string>(
  provider: string,
  prompt: string,
  options: object,
  execute: (signal?: AbortSignal) => Promise<T>,
  pass?: AIPass,
): Promise<T> {
  if (!pass)
    return callAI(
      { feature: "unnamed-saved-call", provider, promptChars: prompt.length },
      (entered) => queuedGeneration(provider, prompt, options, execute, entered),
    );
  const scope = runtime.scopes.getStore();
  if (!scope) {
    // Non-HTTP callers still receive persistence and controls at the provider boundary.
    return runDirectJob(
      {
        path: "",
        method: "DIRECT",
        body: JSON.stringify({ provider, prompt, options, feature: pass.feature }),
        contentType: "application/json",
      },
      aiFeatureLabel(pass.feature),
      () => queuedGeneration(provider, prompt, options, execute, pass),
      (result) => ({ result }),
    );
  }
  pass.identify({ job: scope.id });
  // Before any await, so parallel calls can't swap slots while they wait.
  const slot = scope.cursor++;
  const hash = createHash("sha256")
    .update(JSON.stringify([provider, prompt, options]))
    .digest("hex");
  const seen = (scope.seen ??= new Map());
  const occurrence: number = seen.get(hash) ?? 0;
  seen.set(hash, occurrence + 1);
  await gate(scope);
  await earlierCallAnswered(scope, hash);
  const checkpoint = `${scope.id}-call-${slot}-${hash}`;
  const written = (scope.written ??= new Set());
  const saved = await savedCheckpoint(scope.id, hash, occurrence, written);
  if (saved) return saved.output as T;
  if (scope.replayOnly) throw noSavedReply();
  let hadTurn = false;
  try {
    return await pass.turn(
      { background: !!scope.background, beforeTry: (onHold) => gate(scope, onHold) },
      async (markStarted) => {
        hadTurn = true;
        // The turn may have been a long wait, and this is the last moment before paying.
        if (scope.controller.signal.aborted || (isRequestJob(scope.id) && !(await mayStartRequestCall(scope.id, scope.lease))))
          throw abortError();
        markStarted();
        const { pending, engine } = withGenerationTracking(() => {
          const pending = execute(scope.controller.signal);
          return { pending, engine: localGenerationStatus() };
        });
        // It may reject during the database writes below, before it's awaited.
        pending.catch(() => {});
        const settled = trackCallOut(scope, hash);
        try {
        await saveCallDetails(scope.id, {
          provider,
          model:
            engine.model ||
            (provider === "codex-cli"
              ? codexModelFor((options as { task?: GenerationTask }).task)
              : undefined),
          reasoning:
            engine.reasoning ||
            (provider === "codex-cli"
              ? codexReasoningFor((options as { task?: GenerationTask }).task)
              : undefined),
          startedAt: engine.startedAt || Date.now(),
        }, scope.lease);
        const output = await pending;
        await saveCheckpoint(scope, checkpoint, slot, hash, output);
        written.add(checkpoint);
        return output;
        } finally {
          settled();
        }
      },
    );
  } finally {
    // Pausing during a call takes effect here, with its turn already given back.
    if (hadTurn) await gate(scope);
  }
}
/** A call that was sent can't be taken back, and a stopped one may still answer and be paid
 * for. So a later run of the job waits for the same call to end, and uses its saved reply. One
 * still out after that fails this run, rather than paying for the same call twice. */
async function earlierCallAnswered(scope: Scope, hash: string) {
  if (!isRequestJob(scope.id)) return;
  const key = `${scope.id}:${hash}`;
  const earlier = () => [...(runtime.callsOut!.get(key) ?? [])].filter((call) => call.scope !== scope);
  if (!earlier().length) return;
  await Promise.race([Promise.all(earlier().map((call) => call.done)), sleep(EARLIER_RUN_WAIT_MS)]);
  if (earlier().length)
    throw new Error("Une réponse de l’IA est encore attendue pour cette génération. Réessayez dans un instant.");
}
/** Ends once the call's reply is saved, so a later run finds it. */
function trackCallOut(scope: Scope, hash: string) {
  if (!isRequestJob(scope.id)) return () => {};
  const key = `${scope.id}:${hash}`;
  let end!: () => void;
  const call = { scope, done: new Promise<void>((resolve) => (end = resolve)) };
  const calls = runtime.callsOut!.get(key) ?? new Set();
  runtime.callsOut!.set(key, calls.add(call));
  return () => {
    calls.delete(call);
    if (!calls.size && runtime.callsOut!.get(key) === calls) runtime.callsOut!.delete(key);
    end();
  };
}
/** Matches on the request, not the slot: a replay may reach its calls in another
 * order, and a slot mismatch would pay for a call that already succeeded. */
async function savedCheckpoint(id: string, hash: string, occurrence: number, written: Set<string>) {
  if (isRequestJob(id)) {
    const saved = (await requestCheckpoints(id))
      .filter((row) => row.hash === hash && !written.has(row.id))
      .sort((a, b) => a.slot - b.slot)[occurrence];
    return saved && { output: saved.output };
  }
  const rows = await db.practiceSession.findMany({
    where: {
      kind: "ai_queue_checkpoint",
      reference: id,
      id: { endsWith: `-${hash}` },
    },
    select: { id: true, metaJson: true },
  });
  const slot = (row: { id: string }) =>
    Number(row.id.slice(id.length).match(/^-call-(\d+)-/)?.[1] ?? -1);
  // A parallel identical call of this run may have saved first; its result isn't this call's.
  const saved = rows
    .filter((row) => !written.has(row.id))
    .sort((a, b) => slot(a) - slot(b))[occurrence];
  return saved && { output: parse<{ output: string }>(saved.metaJson).output };
}
async function saveCheckpoint(scope: Scope, id: string, slot: number, hash: string, output: string) {
  if (isRequestJob(scope.id))
    return saveRequestCheckpoint(scope.id, { id, hash, slot, output, group: scope.group ?? null });
  await db.practiceSession.upsert({
    where: { id },
    create: {
      id,
      kind: "ai_queue_checkpoint",
      reference: scope.id,
      questionsJson: "{}",
      metaJson: JSON.stringify({ output, group: scope.group ?? null }),
      status: "completed",
    },
    update: {},
  });
}
async function saveCallDetails(id: string, details: Partial<RequestMeta>, lease?: string) {
  if (isRequestJob(id)) return patchRequestJob(id, details, lease);
  const row = await db.practiceSession.findUniqueOrThrow({ where: { id } });
  await db.practiceSession.update({
    where: { id },
    data: { metaJson: JSON.stringify({ ...parse<Meta>(row.metaJson), ...details }) },
  });
}
/** Run several provider calls as one queue job without an HTTP request, for
 * callers outside the server such as the live eval. */
export function runAIJob<T>(label: string, run: () => Promise<T>) {
  return runDirectJob(
    {
      path: "",
      method: "DIRECT",
      body: JSON.stringify({ job: randomUUID() }),
      contentType: "application/json",
    },
    label,
    run,
    () => ({ done: true }),
  );
}
/** A job that runs in its caller's own stack, as work with no route behind it always has.
 * It takes no job slot: its calls wait for theirs at the gateway. */
async function runDirectJob<T>(seed: Seed, label: string, work: () => Promise<T>, reply: (result: T) => unknown) {
  const id = await createRequestJob(seed, label, { direct: true, background: true });
  const controller = new AbortController();
  return runtime.scopes.run({ id, cursor: 0, controller, background: true }, async () => {
    runtime.controllers.set(id, controller);
    try {
      const result = await work();
      const body = JSON.stringify(reply(result));
      await settleDirectJob(id, {
        status: "completed",
        patch: { response: body, responseStatus: 200, finishedAt: new Date().toISOString() },
      });
      return result;
    } catch (error) {
      await settleDirectJob(id, {
        status: "failed",
        message: error instanceof Error ? error.message : "Génération impossible.",
      });
      throw error;
    } finally {
      runtime.controllers.delete(id);
    }
  });
}
/** Where the finished result opens, and the error a refused reply carries. */
function readReply(seed: Seed, response: Response, body: string) {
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
    else if (seed.path.includes("/schedule")) href = "/schedule";
    else if (
      seed.path.includes("/vocabulary") &&
      seed.path !== "/api/vocabulary/context"
    )
      href = "/vocabulary";
    if (!response.ok) error = data.error || "Génération interrompue.";
  } catch {}
  return { href, error };
}
async function finish(id: string, response: Response) {
  const body = await response.text();
  const row = await db.practiceSession.findUniqueOrThrow({ where: { id } });
  const meta = parse<Meta>(row.metaJson);
  const { href, error } = readReply(parse<Seed>(row.questionsJson), response, body);
  if (error) meta.error = error;
  else if (response.ok) meta.error = undefined;
  await db.practiceSession.updateMany({
    where: { id, status: { notIn: ["stopped", "deleted"] } },
    data: {
      status: response.ok ? "completed" : "failed",
      completedAt: new Date(),
      metaJson: JSON.stringify({
        ...meta,
        response: body,
        responseStatus: response.status,
        href,
      }),
    },
  });
}

/** A feature can explain its current stage without exposing its prompts. */
export async function reportAIQueueStage(label: string) {
  const scope = runtime.scopes.getStore();
  if (!scope) return;
  if (isRequestJob(scope.id)) {
    const job = await jobState(scope.id);
    if (job && !terminal.includes(job.status)) await patchRequestJob(scope.id, { label }, scope.lease);
    return;
  }
  const row = await db.practiceSession.findUnique({ where: { id: scope.id } });
  if (!row || terminal.includes(row.status)) return;
  await db.practiceSession.update({ where: { id: row.id }, data: {
    metaJson: JSON.stringify({ ...parse<Meta>(row.metaJson), label }),
  } });
}
async function fail(id: string, error: unknown) {
  const row = await db.practiceSession.findUnique({ where: { id } });
  if (!row) return;
  await db.practiceSession.updateMany({
    where: { id, status: { notIn: ["stopped", "deleted"] } },
    data: {
      status: "failed",
      metaJson: JSON.stringify({
        ...parse<Meta>(row.metaJson),
        error:
          error instanceof Error ? error.message : "Génération impossible.",
      }),
    },
  });
}
/** Runs what is waiting, old rows and jobs, and returns when all of it has ended. */
export async function runAIQueue(origin: string) {
  runtime.origin = origin;
  const worker = await requestWorker();
  await Promise.all([runOldRows(origin), worker.wake()]);
  await Promise.all([...worker.running.values()]);
}
/** The worker of `withAIQueue` jobs, apart from the engine's so that long engine jobs don't
 * hold up a learner's short requests. Each has `maxConcurrent` jobs, as before Q.1, and the
 * gateway holds every call of both to the one limit. It has no timer: the app wakes it. */
function requestWorker() {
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
  const seed = context.input as Seed;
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
      const response = await requestResponse(jobId, seed, controller, context.leaseToken);
      const body = await response.text();
      signal.throwIfAborted();
      const { href, error } = readReply(seed, response, body);
      const saved = await patchRequestJob(
        jobId,
        {
          response: body,
          responseStatus: response.status,
          href,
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
async function requestResponse(id: string, seed: Seed, controller: AbortController, lease: string) {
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
async function runOldRows(origin: string) {
  if (!runtime.initialized) {
    runtime.initialized = true;
    // A provider cannot survive a server restart. Keep its checkpoints for explicit retry.
    await db.practiceSession.updateMany({
      where: {
        kind,
        id: { notIn: [...runtime.controllers.keys()] },
        status: { in: ["processing", "pausing"] },
      },
      data: { status: "failed" },
    });
  }
  if ((await queueSettings()).paused) return;
  const rows = await db.practiceSession.findMany({
    where: { kind, status: "queued" },
    orderBy: { createdAt: "asc" },
  });
  for (const row of rows) {
    // Job limit: each job may make several calls, which wait for their own slots.
    const config = await queueSettings();
    if (config.paused || runtime.running.size >= config.maxConcurrent) break;
    if (runtime.running.has(row.id) || runtime.controllers.has(row.id))
      continue;
    const seed = parse<Seed>(row.questionsJson);
    const claim = await db.practiceSession.updateMany({
      where: { id: row.id, status: "queued" },
      data: { status: "processing" },
    });
    if (!claim.count) continue;
    const controller = new AbortController();
    runtime.controllers.set(row.id, controller);
    const task = (async () => {
      try {
        if (seed.method === "DIRECT") {
          const input = JSON.parse(seed.body);
          // A row that has failed before is only ever finished from its saved reply.
          const replayOnly = !!parse<Meta>(row.metaJson).attempts?.length;
          if (replayOnly && typeof input.prompt !== "string") throw noSavedReply();
          const { generate } = await import("./client");
          const output = await runtime.scopes.run(
            { id: row.id, cursor: 0, controller, background: true, replayOnly },
            () =>
              generate(input.provider, input.prompt, {
                ...input.options,
                // Rows saved before calls were named have none.
                feature: isAIFeature(input.feature) ? input.feature : "unnamed-saved-call",
              }),
          );
          await finish(row.id, Response.json({ result: output }));
        } else if (runtime.handlers.has(row.id)) {
          const result = await runtime.scopes.run(
            { id: row.id, cursor: 0, controller },
            async () => {
              await gate(runtime.scopes.getStore()!);
              return runtime.handlers.get(row.id)!();
            },
          );
          await finish(row.id, result);
        } else {
          // Stored targets are relative local API paths, never arbitrary remote URLs.
          if (!seed.path.startsWith("/api/") || seed.path.startsWith("//"))
            throw new Error("Cible de génération invalide.");
          const result = await requestLocalRoute(new URL(seed.path, origin), {
            method: seed.method,
            headers: {
              "content-type": seed.contentType,
              "x-frenchprep-ai-job": row.id,
              "x-frenchprep-ai-token": runtime.token,
            },
            body: seed.body,
            signal: controller.signal,
          });
          // The internal route runs all writes and validation before publishing its result.
          await finish(row.id, result);
        }
      } catch (error) {
        await fail(row.id, error);
      } finally {
        runtime.running.delete(row.id);
        runtime.controllers.delete(row.id);
        runtime.handlers.delete(row.id);
      }
    })();
    runtime.running.set(row.id, task);
  }
  await Promise.all([...runtime.running.values()]);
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
            {
              error:
                error instanceof Error
                  ? error.message
                  : "Génération impossible.",
            },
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
      (input.cacheOnly === true &&
        new URL(request.url).pathname === "/api/lookup") ||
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
    const jobId = await enqueueAIRequest(
      {
        path: url.pathname + url.search,
        method: request.method,
        body,
        contentType: request.headers.get("content-type") || "application/json",
        owner: runtime.owners.getStore(),
      },
      label,
    );
    runtime.handlers.set(jobId, () =>
      handler(
        new Request(request.url, {
          method: request.method,
          headers: {
            "content-type":
              request.headers.get("content-type") || "application/json",
          },
          body,
        }),
        ...args,
      ),
    );
    runtime.origin = url.origin;
    void requestWorker()
      .then((worker) => worker.wake())
      .catch(console.error);
    for (let polls = 1; ; polls++) {
      // The worker has no timer, and a check that failed isn't repeated by itself. This
      // request is what someone is waiting on, so it asks again every few seconds.
      if (polls % 20 === 0)
        void requestWorker()
          .then((worker) => worker.wake())
          .catch(console.error);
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
  };
}
