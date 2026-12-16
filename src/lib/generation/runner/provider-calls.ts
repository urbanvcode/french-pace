// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Prisma } from "@prisma/client-frenchprep-v4";
import { db } from "@/lib/db";
import { retryDbWrite } from "./db-retry";
import { RunnerInterrupt } from "./jobs";

/** A reservation survives lease loss, process death, Stop and Retry. A replacement
 * waits five seconds from the first takeover, never past its job deadline. */
export const PROVIDER_CALL_WAIT_MS = 5_000;
/** Per complete() ordinal in one saved try, including explicit Retry and new input.
 * Provider adapters may make several network attempts inside each complete(). */
export const MAX_PROVIDER_CALLS = 2;

const toJson = (value: unknown) => JSON.stringify(value ?? null) ?? "null";
const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!value || typeof value !== "object") return value;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(source)
      .sort()
      .map((key) => [key, sortKeys(source[key])]),
  );
};
export const savedHash = (value: unknown) =>
  createHash("sha256")
    .update(JSON.stringify(sortKeys(JSON.parse(toJson(value)))))
    .digest("hex");

type Receipt = {
  id: string;
  inputHash: string;
  attempts: number;
  waitUntil: number | null;
  state: "pending" | "completed" | "failed";
  outputJson?: string;
};
type Timings = {
  startedAt?: number;
  ms?: number;
  calls?: Record<string, Receipt>;
};
const timingsOf = (json: string) => JSON.parse(json || "{}") as Timings;

/** Preserve call receipts when recording the enclosing part's timings. */
export async function savePartTimings(
  tx: Prisma.TransactionClient,
  jobId: string,
  key: string,
  startedAt: number,
) {
  const row = await tx.generationPart.findUniqueOrThrow({
    where: { jobId_key: { jobId, key } },
  });
  return JSON.stringify({
    ...timingsOf(row.timingsJson),
    startedAt,
    ms: Date.now() - startedAt,
  });
}

/** Waits for a turn under the call limit, then runs `work` holding it. */
export type ProviderCallTurn = <R>(
  work: (markStarted: () => void) => Promise<R>,
) => Promise<R>;

export type SavedProviderCall = <T>(
  input: unknown,
  run: () => Promise<T>,
  /** Taken before the reservation, so waiting for a turn can't use up the call cap. */
  turn?: ProviderCallTurn,
) => Promise<T>;

type CallStep<T> = { value: T } | { wait: number };

/** Results are keyed by request and call order within a saved try. Recipes must
 * issue complete() calls in a stable order. Never use this for non-provider work. */
export function savedProviderCalls({
  jobId,
  key,
  token,
  inputHash,
  signal,
  waitMs,
}: {
  jobId: string;
  key: string;
  token: string;
  inputHash: string;
  signal: AbortSignal;
  waitMs: number;
}): SavedProviderCall {
  let ordinal = 0;
  const where = { jobId_key: { jobId, key } };

  // This write is deliberately independent of the job lease: it only records the
  // response/error of its own reservation. A superseded call cannot overwrite it.
  const finish = async (index: string, id: string, outputJson?: string) => {
    await retryDbWrite(() => db.$transaction(async (tx) => {
      // Acquire SQLite's write lock before reading and merging the JSON.
      await tx.generationPart.updateMany({
        where: { jobId, key },
        data: { updatedAt: new Date() },
      });
      const row = await tx.generationPart.findUniqueOrThrow({ where });
      const timings = timingsOf(row.timingsJson);
      const receipt = timings.calls?.[index];
      if (receipt?.id !== id || receipt.state !== "pending") return;
      timings.calls![index] = {
        ...receipt,
        state: outputJson === undefined ? "failed" : "completed",
        outputJson,
      };
      await tx.generationPart.update({
        where,
        data: { timingsJson: JSON.stringify(timings) },
      });
    }));
  };

  return async <T>(
    input: unknown,
    run: () => Promise<T>,
    turn: ProviderCallTurn = (work) => work(() => {}),
  ): Promise<T> => {
    const index = String(ordinal++);
    const hash = savedHash({ inputHash, input });
    for (;;) {
      signal.throwIfAborted();
      // Waiters only read; don't compete with heartbeats for SQLite's write lock.
      const current = await db.generationPart.findUniqueOrThrow({ where });
      const known = timingsOf(current.timingsJson).calls?.[index];
      if (known?.state === "completed" && known.inputHash === hash)
        return JSON.parse(known.outputJson!) as T;
      if (
        known?.state === "pending" &&
        known.waitUntil !== null &&
        known.waitUntil > Date.now()
      ) {
        await sleep(
          Math.max(1, Math.min(100, known.waitUntil - Date.now())),
          undefined,
          { signal },
        );
        continue;
      }
      const step = await turn(async (markStarted): Promise<CallStep<T>> => {
        const decision = await db.$transaction(async (tx) => {
          // Reservation and ownership check are atomic. Only the current job owner
          // may start a call, but any surviving reservation may supply its response.
          const owned = await tx.generationJob.updateMany({
            where: {
              id: jobId,
              leaseToken: token,
              status: { in: ["processing", "pausing"] },
            },
            data: { updatedAt: new Date() },
          });
          if (!owned.count) throw new RunnerInterrupt("lease-lost");
          const row = await tx.generationPart.findUniqueOrThrow({ where });
          const timings = timingsOf(row.timingsJson);
          const receipt = timings.calls?.[index];
          if (receipt?.state === "completed" && receipt.inputHash === hash)
            return { outputJson: receipt.outputJson! };
          // Start a single, durable grace period on the first takeover, even if the
          // original invocation is already older than the grace. Further lease losses
          // cannot reset it and keep the job waiting forever.
          if (receipt?.state === "pending") {
            if (receipt.waitUntil === null) {
              receipt.waitUntil = Date.now() + waitMs;
              await tx.generationPart.update({
                where,
                data: { timingsJson: JSON.stringify(timings) },
              });
            }
            if (receipt.waitUntil > Date.now())
              return { wait: Math.min(100, receipt.waitUntil - Date.now()) };
          }
          if ((receipt?.attempts ?? 0) >= MAX_PROVIDER_CALLS)
            throw new Error(
              "Limite d’appels atteinte pour cette étape de génération.",
            );
          const next: Receipt = {
            id: randomUUID(),
            inputHash: hash,
            attempts: (receipt?.attempts ?? 0) + 1,
            waitUntil: null,
            state: "pending",
          };
          (timings.calls ??= {})[index] = next;
          await tx.generationPart.update({
            where,
            data: { timingsJson: JSON.stringify(timings) },
          });
          return { id: next.id };
        });
        signal.throwIfAborted();
        if ("outputJson" in decision)
          return { value: JSON.parse(decision.outputJson!) as T };
        if ("wait" in decision) return { wait: decision.wait! };
        const id = decision.id!;
        markStarted();
        let value: T;
        try {
          value = await run();
        } catch (error) {
          await finish(index, id);
          throw error;
        }
        // No abort check here: the response was paid for. Persist it even if the old
        // worker lost its lease while the request was pending. Only then return it.
        const outputJson = toJson(value);
        await finish(index, id, outputJson);
        return { value: JSON.parse(outputJson) as T };
      });
      if ("value" in step) return step.value;
      // Sleeps with its turn given back.
      await sleep(Math.max(1, step.wait), undefined, { signal });
    }
  };
}

/** A rejected result is intentionally regenerated on Retry, within the same cap.
 * Only finished receipts are invalidated; pending paid calls retain their grace. */
export async function invalidateProviderResponses(
  tx: Prisma.TransactionClient,
  jobId: string,
  key: string,
) {
  const where = { jobId_key: { jobId, key } };
  const row = await tx.generationPart.findUniqueOrThrow({ where });
  const timings = timingsOf(row.timingsJson);
  for (const receipt of Object.values(timings.calls ?? {}))
    if (receipt.state === "completed") receipt.state = "failed";
  return JSON.stringify(timings);
}
