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
import {
  acquireCall,
  hasCallRoom,
  releaseCall,
  reportCallLimit,
  reportCallSuccess,
} from "../generation/providers/call-limits";
import { ProviderRateLimitedError, isLimitError } from "../generation/providers/errors";
import { isAutomaticProvider } from "./automatic-providers";
import { savedAIProvider } from "../server/ai-provider-setting";

const kind = "ai_request_queue";
const settingId = "ai-queue-settings";
type Seed = {
  path: string;
  method: string;
  body: string;
  contentType: string;
  owner?: string;
};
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
};
type Waiter = { background: boolean; ticket: number; ready: boolean; provider: string };
type Runtime = {
  token: string;
  scopes: AsyncLocalStorage<Scope>;
  owners: AsyncLocalStorage<string>;
  running: Map<string, Promise<void>>;
  controllers: Map<string, AbortController>;
  handlers: Map<string, () => Promise<Response>>;
  enqueues: Map<string, Promise<string>>;
  transport: number;
  waiters: Set<Waiter>;
  tickets: number;
  initialized: boolean;
};
const globalQueue = globalThis as typeof globalThis & {
  frenchprepAIQueue?: Runtime;
};
const runtime = (globalQueue.frenchprepAIQueue ??= {
  token: randomUUID(),
  scopes: new AsyncLocalStorage(),
  owners: new AsyncLocalStorage(),
  running: new Map(),
  controllers: new Map(),
  handlers: new Map(),
  enqueues: new Map(),
  transport: 0,
  waiters: new Set(),
  tickets: 0,
  initialized: false,
});
// Development hot reload retains the worker and controllers across module revisions.
runtime.enqueues ??= new Map();
runtime.handlers ??= new Map();
runtime.controllers ??= new Map();
runtime.running ??= new Map();
runtime.scopes ??= new AsyncLocalStorage();
runtime.owners ??= new AsyncLocalStorage();
runtime.transport = Number(runtime.transport || 0);
runtime.waiters ??= new Set();
runtime.tickets ??= 0;
runtime.token ??= randomUUID();
runtime.initialized ??= false;
const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
const parse = <T>(value: string | null): T => JSON.parse(value || "{}");
const terminal = ["completed", "failed", "stopped", "deleted"];
export const abortError = () =>
  Object.assign(new Error("Génération arrêtée."), { name: "AbortError" });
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
  const rows = await db.practiceSession.findMany({
    where: { kind, status: { not: "deleted" } },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((row) => {
    const { response: _response, ...meta } = parse<Meta>(row.metaJson);
    const seed = parse<Seed>(row.questionsJson);
    const contextResult =
      row.status === "completed"
        ? savedWordContextResult(seed.path, seed.body, _response)
        : undefined;
    return {
      ...meta,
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
  const existing = await db.practiceSession.findFirst({
    where: {
      kind,
      reference,
      status: { in: ["queued", "processing", "paused", "pausing"] },
    },
  });
  if (existing) return existing.id;
  const id = `ai-${randomUUID()}`;
  let provider: string | undefined;
  try {
    provider = JSON.parse(seed.body).provider;
  } catch {}
  await db.practiceSession.create({
    data: {
      id,
      kind,
      reference,
      status: "queued",
      questionsJson: JSON.stringify(seed),
      metaJson: JSON.stringify({ label, provider }),
    },
  });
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
export async function changeAIQueue(
  action: "stop" | "pause" | "resume" | "delete" | "retry",
  id?: string,
) {
  if (!id && action === "delete") await settings({ paused: false });
  if (!id && (action === "pause" || action === "resume"))
    await settings({ paused: action === "pause" });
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
    let freshActivityDraft = false;
    // "tentatives" is the wording of activity failures saved before 1.7.11+3.
    if (action === "retry" && row.status === "failed" && seed.path === "/api/scheduled-activities" && /après (?:trois|\d+) (?:essais|tentatives)/u.test(meta.error || "")) {
      try { freshActivityDraft = JSON.parse(seed.body).action === "generate"; } catch {}
    }
    const freshStudioDraft = action === "retry" && row.status === "failed" && seed.path.startsWith("/api/grammar-lab/studio/") && /après (?:trois|\d+) essais|Relecture Studio/u.test(meta.error || "");
    if (freshActivityDraft || freshStudioDraft) {
      // The rejected block would replay identically; accepted stages before it resume.
      await discardRejectedBlock(row.id);
    }
    if (action === "retry") {
      // Reload the route on retry instead of retaining an obsolete development handler.
      runtime.handlers.delete(row.id);
      delete meta.error; delete meta.response; delete meta.responseStatus;
    }
    await db.practiceSession.updateMany({
      where: { id: row.id, status: row.status },
      data: { status, ...(status === "queued" ? { completedAt: null } : {}), ...(action === "retry" ? {metaJson: JSON.stringify(meta)} : {}) },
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
async function gate(scope: Scope) {
  while (true) {
    const row = await db.practiceSession.findUnique({
      where: { id: scope.id },
    });
    if (
      !row ||
      ["stopped", "deleted", "failed"].includes(row.status) ||
      scope.controller.signal.aborted
    )
      throw abortError();
    const config = await queueSettings();
    const owner = parse<Seed>(row.questionsJson).owner;
    const parent = owner
      ? await db.practiceSession.findUnique({ where: { id: owner } })
      : null;
    if (parent && ["stopped", "dismissed", "cancelled"].includes(parent.status))
      throw abortError();
    if (
      !config.paused &&
      parent?.status !== "paused" &&
      !["paused", "pausing"].includes(row.status)
    )
      return;
    if (row.status === "pausing")
      await db.practiceSession.updateMany({
        where: { id: row.id, status: "pausing" },
        data: { status: "paused" },
      });
    await sleep(200);
  }
}
/** All provider calls use this gate, including repairs and multi-stage generation. */
export async function queuedGeneration<T extends string>(
  provider: string,
  prompt: string,
  options: object,
  execute: (signal?: AbortSignal) => Promise<T>,
): Promise<T> {
  const scope = runtime.scopes.getStore();
  if (!scope) {
    // Non-HTTP callers still receive persistence and controls at the provider boundary.
    const id = await enqueueAIRequest(
      {
        path: "",
        method: "DIRECT",
        body: JSON.stringify({ provider, prompt, options }),
        contentType: "application/json",
      },
      "Génération IA",
    );
    return runtime.scopes.run(
      { id, cursor: 0, controller: new AbortController(), background: true },
      async () => {
        const current = runtime.scopes.getStore()!;
        runtime.controllers.set(id, current.controller);
        await db.practiceSession.update({
          where: { id },
          data: { status: "processing" },
        });
        try {
          const result = await queuedGeneration(
            provider,
            prompt,
            options,
            execute,
          );
          await finish(id, Response.json({ result }));
          return result;
        } catch (error) {
          await fail(id, error);
          throw error;
        } finally {
          runtime.controllers.delete(id);
        }
      },
    );
  }
  // Before any await, so parallel calls can't swap slots while they wait.
  const slot = scope.cursor++;
  const hash = createHash("sha256")
    .update(JSON.stringify([provider, prompt, options]))
    .digest("hex");
  const seen = (scope.seen ??= new Map());
  const occurrence: number = seen.get(hash) ?? 0;
  seen.set(hash, occurrence + 1);
  await gate(scope);
  const checkpoint = `${scope.id}-call-${slot}-${hash}`;
  const written = (scope.written ??= new Set());
  const saved = await savedCheckpoint(scope.id, hash, occurrence, written);
  if (saved) return parse<{ output: T }>(saved.metaJson).output;
  // Provider slots are granted in turn: learner jobs first, then
  // arrival order. Polling races let a stream of background preparation
  // starve a long learner generation indefinitely.
  const waiter: Waiter = {
    background: !!scope.background,
    ticket: runtime.tickets++,
    ready: false,
    provider,
  };
  runtime.waiters.add(waiter);
  try {
    while (true) {
      // A paused operation is skipped so it releases its turn to other jobs.
      waiter.ready = false;
      await gate(scope);
      waiter.ready = true;
      // Call limit: the learner's overall setting and this provider's own limit.
      const { maxConcurrent } = await queueSettings();
      if (runtime.transport < maxConcurrent && nextWaiter() === waiter) {
        runtime.transport++;
        acquireCall(provider);
        break;
      }
      await sleep(100);
    }
  } finally {
    runtime.waiters.delete(waiter);
  }
  try {
    const { pending, engine } = withGenerationTracking(() => {
      const pending = execute(scope.controller.signal);
      return { pending, engine: localGenerationStatus() };
    });
    // It may reject during the database writes below, before it's awaited.
    pending.catch(() => {});
    const row = await db.practiceSession.findUniqueOrThrow({
      where: { id: scope.id },
    });
    await db.practiceSession.update({
      where: { id: row.id },
      data: {
        metaJson: JSON.stringify({
          ...parse<Meta>(row.metaJson),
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
        }),
      },
    });
    const output = await pending;
    reportCallSuccess(provider);
    await db.practiceSession.upsert({
      where: { id: checkpoint },
      create: {
        id: checkpoint,
        kind: "ai_queue_checkpoint",
        reference: scope.id,
        questionsJson: "{}",
        metaJson: JSON.stringify({ output, group: scope.group ?? null }),
        status: "completed",
      },
      update: {},
    });
    written.add(checkpoint);
    return output;
  } catch (error) {
    if (isLimitError(error))
      reportCallLimit(
        provider,
        error instanceof ProviderRateLimitedError ? error.retryAfterMs : null,
      );
    throw error;
  } finally {
    runtime.transport--;
    releaseCall(provider);
    await gate(scope);
  }
}
/** Matches on the request, not the slot: a replay may reach its calls in another
 * order, and a slot mismatch would pay for a call that already succeeded. */
async function savedCheckpoint(id: string, hash: string, occurrence: number, written: Set<string>) {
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
  return rows
    .filter((row) => !written.has(row.id))
    .sort((a, b) => slot(a) - slot(b))[occurrence];
}
function nextWaiter() {
  let next: Waiter | undefined;
  for (const waiter of runtime.waiters)
    if (
      waiter.ready &&
      // A provider that's full or backing off doesn't hold up the others.
      hasCallRoom(waiter.provider) &&
      (!next ||
        (Number(waiter.background) - Number(next.background) ||
          waiter.ticket - next.ticket) < 0)
    )
      next = waiter;
  return next;
}
/** Run several provider calls as one queue job without an HTTP request, for
 * callers outside the server such as the live eval. */
export async function runAIJob<T>(label: string, run: () => Promise<T>) {
  const id = await enqueueAIRequest(
    {
      path: "",
      method: "DIRECT",
      body: JSON.stringify({ job: randomUUID() }),
      contentType: "application/json",
    },
    label,
  );
  return runtime.scopes.run(
    { id, cursor: 0, controller: new AbortController(), background: true },
    async () => {
      runtime.controllers.set(id, runtime.scopes.getStore()!.controller);
      await db.practiceSession.update({
        where: { id },
        data: { status: "processing" },
      });
      try {
        const result = await run();
        await finish(id, Response.json({ done: true }));
        return result;
      } catch (error) {
        await fail(id, error);
        throw error;
      } finally {
        runtime.controllers.delete(id);
      }
    },
  );
}
async function finish(id: string, response: Response) {
  const body = await response.text();
  const row = await db.practiceSession.findUniqueOrThrow({ where: { id } });
  const meta = parse<Meta>(row.metaJson);
  let href: string | undefined;
  try {
    const data = JSON.parse(body);
    const seed = parse<Seed>(row.questionsJson);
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
    meta.error = response.ok
      ? undefined
      : data.error || "Génération interrompue.";
  } catch {}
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
export async function runAIQueue(origin: string) {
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
          const { generate } = await import("./client");
          const output = await runtime.scopes.run(
            { id: row.id, cursor: 0, controller, background: true },
            () => generate(input.provider, input.prompt, input.options),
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
      return runtime.scopes.run({ id, cursor: 0, controller }, async () => {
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
    void runAIQueue(url.origin).catch(console.error);
    while (true) {
      const row = await db.practiceSession.findUniqueOrThrow({
        where: { id: jobId },
      });
      const meta = parse<Meta>(row.metaJson);
      if (["stopped", "deleted"].includes(row.status))
        return Response.json({ error: "Génération arrêtée." }, { status: 409 });
      if (terminal.includes(row.status))
        return new Response(
          meta.response ||
            JSON.stringify({
              error:
                meta.error ||
                "Génération interrompue. Réessayez depuis la file.",
            }),
          {
            status:
              meta.responseStatus || (row.status === "completed" ? 200 : 400),
            headers: { "content-type": "application/json" },
          },
        );
      await sleep(250);
    }
  };
}
