// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { GenerationRecipes, GenerationWorker } from "../generation/runner/worker";

/** What a request's code runs under, and what this process alone knows about running jobs. */
// Background preparation (no learner request behind it) yields the provider to learner jobs.
export type Scope = {
  id: string;
  cursor: number;
  controller: AbortController;
  background?: boolean;
  /** First call slot of the validated block in progress (see checkpointGroup). */
  group?: number;
  /** How many calls with each request hash this run has made. */
  seen?: Map<string, number>;
  /** Saved replies this run wrote itself, which are not earlier results to replay. */
  written?: Set<string>;
  /** Only saved replies may be used: a call with none fails instead of reaching the provider. */
  replayOnly?: boolean;
  /** This run's claim on its job. A job with no worker behind it has none. */
  lease?: string;
  /** The step last reported, so a follower's loop writes only when it changes. */
  step?: string;
};
type Runtime = {
  token: string;
  scopes: AsyncLocalStorage<Scope>;
  owners: AsyncLocalStorage<string>;
  controllers: Map<string, AbortController>;
  handlers: Map<string, () => Promise<Response>>;
  enqueues: Map<string, Promise<string>>;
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
export const runtime: Runtime = (globalQueue.frenchprepAIQueue ??= {
  token: randomUUID(),
  scopes: new AsyncLocalStorage(),
  owners: new AsyncLocalStorage(),
  controllers: new Map(),
  handlers: new Map(),
  enqueues: new Map(),
  stopAllCount: 0,
});
// Development hot reload retains the worker and controllers across module revisions.
runtime.enqueues ??= new Map();
runtime.handlers ??= new Map();
runtime.controllers ??= new Map();
runtime.scopes ??= new AsyncLocalStorage();
runtime.owners ??= new AsyncLocalStorage();
runtime.token ??= randomUUID();
runtime.stopAllCount ??= 0;
runtime.recipes ??= new Map();
runtime.leases ??= new Map();
runtime.callsOut ??= new Map();
runtime.routeRuns ??= new Map();

export const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
export const terminal = ["completed", "failed", "stopped", "deleted"];
export const abortError = () =>
  Object.assign(new Error("Génération arrêtée."), { name: "AbortError" });
/** Stop on the job this code runs under, for work that waits on something else. */
export const aiQueueStopSignal = () => runtime.scopes.getStore()?.controller.signal;
/** The stop signal of the queued request this code runs in, if any. */
export const aiQueueSignal = () => runtime.scopes.getStore()?.controller.signal;
/** Background loops compare this with the value they started at, to learn that « Stop all » was used. */
export const aiQueueStopAllCount = () => runtime.stopAllCount;
export const withWordQueueOwner = <T>(id: string, fn: () => Promise<T>) =>
  runtime.owners.run(id, fn);
