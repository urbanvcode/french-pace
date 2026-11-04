import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import path from "node:path";
import { dataPath } from "@/lib/runtime-paths";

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
};
export type GenerationErrorKind =
  | "cancelled"
  | "timeout"
  | "rate_limit"
  | "auth"
  | "other";

const MAX_LOG_BYTES = 5_000_000;
const listeners = new Set<(record: GenerationCallRecord) => void>();

export function generationTelemetryFile() {
  return dataPath("telemetry", "generation-calls.jsonl");
}

export function classifyGenerationError(error: unknown): GenerationErrorKind {
  const message = error instanceof Error ? error.message : String(error);
  if (/annul|cancel|abort/iu.test(message)) return "cancelled";
  if (/timed? ?out|ETIMEDOUT|deadline|trop de temps|did not reply within|ran out of time/iu.test(message))
    return "timeout";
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
export async function measureGenerationCall(
  meta: {
    provider: string;
    model: string | null;
    task: string;
    reasoning: string | null;
    promptChars: number;
  },
  run: (markStarted: () => void) => Promise<string>,
  now: () => number = Date.now,
) {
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
    record(
      entry({
        outputChars: output.length,
        outcome:
          startedAt === null ? "replayed" : output.trim() ? "ok" : "empty",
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
