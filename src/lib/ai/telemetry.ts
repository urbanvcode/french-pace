// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import path from "node:path";
import { dataPath } from "@/lib/runtime-paths";
import {
  GenerationCancelledError,
  ProviderAuthError,
  ProviderEmptyError,
  ProviderIncompleteError,
  ProviderRateLimitedError,
  ProviderRejectedError,
  ProviderTransientError,
  ProviderTruncatedError,
} from "../generation/providers/errors";

/** One provider call. Holds sizes and timings only, never prompt or reply text,
 * and an error category instead of a message, which can carry account details. */
export type GenerationCallRecord = {
  at: string;
  provider: string;
  model: string | null;
  task: string;
  reasoning: string | null;
  queueWaitMs: number;
  durationMs: number;
  promptChars: number;
  outputChars: number;
  outcome: "ok" | "empty" | "error" | "replayed";
  errorKind?: GenerationErrorKind;
  /** Always set on calls through the gateway. Older log lines don't have them. */
  feature?: string;
  /** The queue row or engine job. */
  job?: string | null;
  stage?: string | null;
  /** The engine's part row. */
  part?: string;
  profile?: string;
};
export type GenerationErrorKind =
  | "cancelled"
  | "timeout"
  | "rate_limit"
  | "auth"
  | "truncated"
  | "incomplete"
  | "empty"
  | "rejected"
  | "transient"
  | "other";
/** The old path's text, or a provider's whole result on the engine path. */
export type GenerationOutput = string | { text: string };

const MAX_LOG_BYTES = 5_000_000;
const listeners = new Set<(record: GenerationCallRecord) => void>();

export function generationTelemetryFile() {
  return dataPath("telemetry", "generation-calls.jsonl");
}

/** Typed errors decide first. Wording is the fallback for errors that aren't typed. */
export function classifyGenerationError(error: unknown): GenerationErrorKind {
  if (error instanceof GenerationCancelledError) return "cancelled";
  if (error instanceof Error && ["AbortError", "RunnerInterrupt"].includes(error.name))
    return "cancelled";
  if (error instanceof ProviderRateLimitedError) return "rate_limit";
  if (error instanceof ProviderAuthError) return "auth";
  if (error instanceof ProviderTruncatedError) return "truncated";
  if (error instanceof ProviderIncompleteError) return "incomplete";
  if (error instanceof ProviderEmptyError) return "empty";
  if (error instanceof ProviderRejectedError) return "rejected";
  const message = error instanceof Error ? error.message : String(error);
  if (/annul|cancel|abort/iu.test(message)) return "cancelled";
  if (/timed? ?out|ETIMEDOUT|deadline|trop de temps|did not reply within|ran out of time/iu.test(message))
    return "timeout";
  if (error instanceof ProviderTransientError) return "transient";
  if (/429|quota|rate.?limit|resource_exhausted/iu.test(message))
    return "rate_limit";
  if (/401|403|sign in|sign into|login|unauthori[sz]ed|api.?key/iu.test(message))
    return "auth";
  return "other";
}

/** Observe calls in this process. The live eval uses it to attribute calls to a cell. */
export function onGenerationCall(listener: (record: GenerationCallRecord) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Telemetry must never affect generation, so any failure here is ignored. */
function record(entry: GenerationCallRecord) {
  for (const listener of listeners) {
    try {
      listener(entry);
    } catch {}
  }
  try {
    const file = generationTelemetryFile();
    mkdirSync(path.dirname(file), { recursive: true });
    try {
      if (statSync(file).size > MAX_LOG_BYTES) renameSync(file, `${file}.1`);
    } catch {}
    appendFileSync(file, `${JSON.stringify(entry)}\n`);
  } catch {}
}

/** Time one provider call. `run` calls `markStarted` when it leaves the queue, so
 * waiting is reported apart from work. A call that never starts was a replay of
 * saved output. */
export async function measureGenerationCall<T extends GenerationOutput>(
  meta: {
    provider: string;
    model: string | null;
    task: string;
    reasoning: string | null;
    promptChars: number;
    feature?: string;
    job?: string | null;
    stage?: string | null;
    part?: string;
    profile?: string;
  },
  run: (markStarted: () => void) => Promise<T>,
  now: () => number = Date.now,
): Promise<T> {
  const queuedAt = now();
  let startedAt: number | null = null;
  const entry = (
    result: Pick<GenerationCallRecord, "outputChars" | "outcome" | "errorKind">,
  ): GenerationCallRecord => {
    const finishedAt = now();
    return {
      at: new Date(queuedAt).toISOString(),
      ...meta,
      queueWaitMs: (startedAt ?? finishedAt) - queuedAt,
      durationMs: startedAt === null ? 0 : finishedAt - startedAt,
      ...result,
    };
  };
  try {
    const output = await run(() => {
      startedAt ??= now();
    });
    const text = typeof output === "string" ? output : output.text;
    record(
      entry({
        outputChars: text.length,
        outcome:
          startedAt === null ? "replayed" : text.trim() ? "ok" : "empty",
      }),
    );
    return output;
  } catch (error) {
    record(
      entry({
        outputChars: 0,
        outcome: "error",
        errorKind: classifyGenerationError(error),
      }),
    );
    throw error;
  }
}
