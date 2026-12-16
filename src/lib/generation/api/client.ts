// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { JobView } from "./jobs";

export type { JobView } from "./jobs";
export type Fetcher = typeof fetch;

export const isFinished = (job: Pick<JobView, "status"> | null) =>
  !!job && ["completed", "failed", "stopped"].includes(job.status);

/** Errors here are already learner-facing sentences from the API, or a fixed fallback. */
const FALLBACK = "La génération n’a pas pu être suivie. Réessayez dans un instant.";
async function read(response: Response): Promise<JobView> {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof body?.error === "string" ? body.error : FALLBACK);
  return body as JobView;
}

export const startGenerationJob = (recipe: string, input?: unknown, fetcher: Fetcher = fetch) =>
  fetcher("/api/generation/jobs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ recipe, input }),
  }).then(read);

export const fetchGenerationJob = (id: string, fetcher: Fetcher = fetch) =>
  fetcher(`/api/generation/jobs/${encodeURIComponent(id)}`, { cache: "no-store" }).then(read);

export const changeGenerationJobStatus = (id: string, action: "retry" | "stop" | "pause" | "resume", fetcher: Fetcher = fetch) =>
  fetcher(`/api/generation/jobs/${encodeURIComponent(id)}/${action}`, { method: "POST" }).then(read);

/** Polls until the job reaches an end state or the signal aborts. A failed poll is
 * reported and tried again; it doesn't end the loop. */
export async function followGenerationJob({
  id,
  onUpdate,
  onError,
  signal,
  intervalMs = 700,
  fetcher = fetch,
  wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
}: {
  id: string;
  onUpdate(job: JobView): void;
  onError?(message: string): void;
  signal: AbortSignal;
  intervalMs?: number;
  fetcher?: Fetcher;
  wait?(ms: number): Promise<void>;
}) {
  while (!signal.aborted) {
    try {
      const job = await fetchGenerationJob(id, fetcher);
      if (signal.aborted) return;
      onUpdate(job);
      if (isFinished(job)) return;
    } catch (error) {
      if (signal.aborted) return;
      onError?.(error instanceof Error ? error.message : FALLBACK);
    }
    await wait(intervalMs);
  }
}
