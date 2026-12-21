// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { createHash, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { localGenerationStatus, withGenerationTracking } from "./local-cli";
import { codexModelFor, codexReasoningFor, type GenerationTask } from "./generation-policy";
import { callAI, type AIPass } from "./gateway";
import { aiFeatureLabel } from "./features";
import {
  EARLIER_RUN_WAIT_MS,
  createRequestJob,
  mayStartRequestCall,
  patchRequestJob,
  requestCheckpoints,
  requestSeed,
  requestTelemetry,
  saveRequestCheckpoint,
  settleDirectJob,
  type RequestMeta,
  type RequestSeed,
} from "./request-jobs";
import { pushStep, stepName } from "../job-steps";
import { queueSettings } from "./request-settings";
import { abortError, runtime, sleep, terminal, type Scope } from "./request-scope";

/** The job's side of one AI call: pause and stop, the fence on a lost lease, and saved replies. */

/** A retried background job has no caller waiting for a new reply, so it never pays for one. */
export const noSavedReply = () =>
  new Error(
    "Cette requête n’a pas de réponse enregistrée et ne peut pas être relancée seule. Relancez l’opération qui l’a créée.",
  );
async function jobState(id: string) {
  const job = await db.generationJob.findUnique({ where: { id } });
  return job && { status: job.status, owner: requestSeed(job).owner, leaseToken: job.leaseToken };
}
const settlePause = (id: string) =>
  db.generationJob.updateMany({ where: { id, status: "pausing" }, data: { status: "paused" } });
/** For work that waits on something else: whether the job it runs under was paused. */
export async function aiQueueRowHeld() {
  const scope = runtime.scopes.getStore();
  if (!scope) return false;
  const row = await jobState(scope.id);
  if (row?.status === "pausing") await settlePause(scope.id);
  return row?.status === "pausing" || row?.status === "paused";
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
export async function gate(scope: Scope, onHold?: () => void) {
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
/** The job's side of an AI call: pause and stop, and saved replies. The call limit and
 * telemetry are the gateway's. A caller that hasn't entered the gateway is sent through it
 * unnamed; `tests/ai-gateway.test.ts` keeps the app's own calls named. */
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
        if (scope.controller.signal.aborted || !(await mayStartRequestCall(scope.id, scope.lease)))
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
          await patchRequestJob(scope.id, {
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
          await saveRequestCheckpoint(scope.id, { id: checkpoint, hash, slot, output, group: scope.group ?? null });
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
  const key = `${scope.id}:${hash}`;
  const earlier = () => [...(runtime.callsOut!.get(key) ?? [])].filter((call) => call.scope !== scope);
  if (!earlier().length) return;
  await Promise.race([Promise.all(earlier().map((call) => call.done)), sleep(EARLIER_RUN_WAIT_MS)]);
  if (earlier().length)
    throw new Error("Une réponse de l’IA est encore attendue pour cette génération. Réessayez dans un instant.");
}
/** Ends once the call's reply is saved, so a later run finds it. */
function trackCallOut(scope: Scope, hash: string) {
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
  // A parallel identical call of this run may have saved first; its result isn't this call's.
  const saved = (await requestCheckpoints(id))
    .filter((row) => row.hash === hash && !written.has(row.id))
    .sort((a, b) => a.slot - b.slot)[occurrence];
  return saved && { output: saved.output };
}
/** Run several provider calls as one queue job without an HTTP request, such as a background
 * preparation. `route` is the request that would do the same work: a Retry sends it, since the
 * caller's own stack is gone by then. */
export function runAIJob<T>(label: string, run: () => Promise<T>, route?: { path: string; body: object }) {
  return runDirectJob(
    route
      ? { path: route.path, method: "POST", body: JSON.stringify(route.body), contentType: "application/json" }
      : {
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
async function runDirectJob<T>(seed: RequestSeed, label: string, work: () => Promise<T>, reply: (result: T) => unknown) {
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
/** A feature can explain its current stage without exposing its prompts. */
export async function reportAIQueueStage(label: string) {
  const scope = runtime.scopes.getStore();
  if (!scope) return;
  const job = await db.generationJob.findUnique({ where: { id: scope.id } });
  if (!job || terminal.includes(job.status)) return;
  const telemetry = requestTelemetry(job);
  await patchRequestJob(
    scope.id,
    { label, title: telemetry.title ?? telemetry.label, steps: pushStep(telemetry.steps, stepName(label)) },
    scope.lease,
  );
}
/** Names the job after the activity it serves: its title, competence and page. */
export async function describeAIJob(about: { title: string; href?: string; activity: NonNullable<RequestMeta["activity"]> }) {
  const scope = runtime.scopes.getStore();
  if (scope) await patchRequestJob(scope.id, about, scope.lease);
}
/** For a job that follows an engine job: its step, when that changes. The name in the list stays. */
export async function reportAIQueueStep(step: string | undefined, plan?: string[]) {
  const scope = runtime.scopes.getStore();
  if (!scope || !step || scope.step === step) return;
  scope.step = step;
  const job = await db.generationJob.findUnique({ where: { id: scope.id } });
  if (!job || terminal.includes(job.status)) return;
  await patchRequestJob(scope.id, { steps: pushStep(requestTelemetry(job).steps, step, plan) }, scope.lease);
}
