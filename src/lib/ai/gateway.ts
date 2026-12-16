// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { LEGACY_TASKS, PROVIDER_DEFAULTS, resolveGenerationConfig } from "../generation/config";
import type { GenerationProviderId, GenerationStage, GenerationTask } from "../generation/config";
import {
  acquireCall,
  hasCallRoom,
  releaseCall,
  reportCallDuration,
  reportCallLimit,
  reportCallSuccess,
} from "../generation/providers/call-limits";
import { ProviderRateLimitedError, isLimitError } from "../generation/providers/errors";
// Not the queue: the engine loads this at boot, and the queue would load the whole AI client.
import { sharedQueueSettings } from "../generation/runner/jobs";
import { DEFAULT_PROFILE_ID, isAIFeature, type AIFeature } from "./features";
import { measureGenerationCall, type GenerationOutput } from "./telemetry";

/** A coding mistake: a call reached the gateway with no feature name. */
export class AIFeatureRequiredError extends Error {
  constructor() {
    super("Every AI call must name its feature.");
    this.name = "AIFeatureRequiredError";
  }
}

export type AICall = {
  feature: AIFeature;
  provider: string;
  promptChars: number;
  /** The queue row or engine job, when it isn't known until the call is routed. */
  job?: string | null;
  stage?: GenerationStage | null;
  /** The engine's part row. */
  part?: string;
  profile?: string;
  task?: GenerationTask;
  /** Worked out from the provider's settings when left out. */
  model?: string | null;
  reasoning?: string | null;
};

export type TurnControls = {
  /** Stops waiting for a turn. The old path leaves this out: its Stop arrives through `beforeTry`. */
  signal?: AbortSignal;
  /** Preparation nobody is waiting for yields to learner work. */
  background?: boolean;
  /** Runs before each try for a turn, and may throw for stop. To hold for a pause it
   * calls `onHold` first, which gives up its place until the hold ends. */
  beforeTry?: (onHold: () => void) => Promise<void>;
  /** Told when this call starts waiting, gets its turn and is finished. The engine's job
   * budget stops counting while a job only waits; the waiting itself stays in here. */
  onPhase?: (phase: TurnPhase) => void;
};

export type TurnPhase = "waiting" | "holding" | "done";

export type AIPass = {
  readonly feature: AIFeature;
  /** Waits for a turn under the call limit and runs `work` holding it. `work` calls
   * `markStarted` right before the provider call. Limit errors slow every later call. */
  turn<R>(controls: TurnControls, work: (markStarted: () => void) => Promise<R>): Promise<R>;
  /** Details only known once the call has been routed. */
  identify(details: { job?: string; model?: string }): void;
};

type Waiter = { background: boolean; ticket: number; ready: boolean; provider: string };
type GatewayState = { transport: number; waiters: Set<Waiter>; tickets: number };
const store = globalThis as typeof globalThis & { frenchprepAIGateway?: GatewayState };
const state = (store.frenchprepAIGateway ??= { transport: 0, waiters: new Set(), tickets: 0 });

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function nextWaiter() {
  let next: Waiter | undefined;
  for (const waiter of state.waiters)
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

async function takeTurn<R>(
  provider: string,
  callKind: string,
  { signal, background, beforeTry, onPhase }: TurnControls,
  markStarted: () => void,
  work: (markStarted: () => void) => Promise<R>,
): Promise<R> {
  // Provider slots are granted in turn: learner jobs first, then arrival order.
  // Polling races let a stream of background preparation starve a long learner
  // generation indefinitely.
  const waiter: Waiter = {
    background: !!background,
    ticket: state.tickets++,
    ready: false,
    provider,
  };
  state.waiters.add(waiter);
  onPhase?.("waiting");
  try {
    while (true) {
      // A paused operation is skipped so it releases its turn to other jobs. Only a real
      // hold counts: dropping out for every quick check would let background work slip
      // past a learner call in that moment.
      await beforeTry?.(() => {
        waiter.ready = false;
      });
      signal?.throwIfAborted();
      waiter.ready = true;
      // Call limit: the learner's overall setting and this provider's own limit.
      const { maxConcurrent } = await sharedQueueSettings();
      if (state.transport < maxConcurrent && nextWaiter() === waiter) {
        state.transport++;
        acquireCall(provider);
        break;
      }
      await sleep(100);
    }
  } catch (error) {
    onPhase?.("done");
    throw error;
  } finally {
    state.waiters.delete(waiter);
  }
  onPhase?.("holding");
  let called = false;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    state.transport--;
    releaseCall(provider);
  };
  // Providers stop on abort. One that doesn't must not hold this turn for good once
  // its job has let go; a late reply can still save itself.
  signal?.addEventListener("abort", release, { once: true });
  let calledAt = 0;
  try {
    const output = await work(() => {
      called = true;
      calledAt = Date.now();
      markStarted();
    });
    if (called) {
      // First, so a stall holds back the call that is added back for this success.
      reportCallDuration(provider, Date.now() - calledAt, callKind);
      reportCallSuccess(provider);
    }
    return output;
  } catch (error) {
    if (isLimitError(error))
      reportCallLimit(
        provider,
        error instanceof ProviderRateLimitedError ? error.retryAfterMs : null,
      );
    throw error;
  } finally {
    signal?.removeEventListener("abort", release);
    release();
    onPhase?.("done");
  }
}

/** Telemetry must never affect generation. */
function configuredCall(call: AICall) {
  if (!(call.provider in PROVIDER_DEFAULTS)) return null;
  try {
    return resolveGenerationConfig({
      provider: call.provider as GenerationProviderId,
      task: call.task,
      stage: call.stage ?? undefined,
    });
  } catch {
    return null;
  }
}

/**
 * The one way to an AI provider. Telemetry, the call limit, learner-first order and the
 * response to limit errors live here, whichever way the call is saved. `route` adds that
 * path's durable bookkeeping (queue checkpoints or engine receipts) and makes its
 * provider call inside `pass.turn`. If it replays a saved reply without taking a turn,
 * no slot is used and the call is recorded as a replay.
 */
export async function callAI<T extends GenerationOutput>(
  call: AICall,
  route: (pass: AIPass) => Promise<T>,
): Promise<T> {
  if (!isAIFeature(call.feature)) throw new AIFeatureRequiredError();
  const config = call.model === undefined || call.reasoning === undefined ? configuredCall(call) : null;
  const details = { job: call.job ?? null, model: call.model ?? config?.model ?? null };
  const task = call.task ?? "general";
  const stage = call.stage ?? (LEGACY_TASKS[task]?.stage as GenerationStage | undefined) ?? null;
  // Stall detection compares a call only with others of its kind.
  const callKind = [call.feature, stage, call.part].filter(Boolean).join("/");
  return measureGenerationCall(
    {
      provider: call.provider,
      get model() {
        return details.model;
      },
      task,
      reasoning: call.reasoning ?? config?.reasoning ?? null,
      promptChars: call.promptChars,
      feature: call.feature,
      get job() {
        return details.job;
      },
      stage,
      ...(call.part ? { part: call.part } : {}),
      profile: call.profile ?? DEFAULT_PROFILE_ID,
    },
    (markStarted) =>
      route({
        feature: call.feature,
        turn: (controls, work) => takeTurn(call.provider, callKind, controls, markStarted, work),
        identify: ({ job, model }) => {
          if (job) details.job = job;
          if (model) details.model = model;
        },
      }),
  );
}
