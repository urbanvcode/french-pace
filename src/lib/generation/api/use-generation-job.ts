"use client";
import { useCallback, useEffect, useState } from "react";
import { changeGenerationJobStatus, followGenerationJob, isFinished, type JobView } from "./client";

/** Follows one generation job. `stages` and `partial` fill in while it runs, `result`
 * arrives with the end. Nothing here carries provider or model details. */
export function useGenerationJob(id: string | null, intervalMs = 700) {
  const [job, setJob] = useState<JobView | null>(null);
  const [error, setError] = useState("");
  // Bumped by retry so the same job id is followed again.
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void followGenerationJob({
      id,
      intervalMs,
      signal: controller.signal,
      onUpdate: (next) => {
        setJob(next);
        setError("");
      },
      onError: setError,
    });
    return () => controller.abort();
  }, [id, intervalMs, round]);

  const retry = useCallback(async () => {
    if (!id) return;
    try {
      setJob(await changeGenerationJobStatus(id, "retry"));
      setError("");
      setRound((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La génération n’a pas pu être relancée.");
    }
  }, [id]);

  const current = job && job.id === id ? job : null;
  return {
    job: current,
    stages: current?.stages ?? [],
    partial: current?.partial ?? {},
    result: current?.result ?? null,
    error: current?.error?.message || error,
    finished: isFinished(current),
    retry,
  };
}
