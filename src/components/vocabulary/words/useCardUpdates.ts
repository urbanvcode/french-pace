// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import { refreshWords } from "@/lib/word-changes";
import { useRouter } from "next/navigation";
import { post } from "@/components/ui";
import { serviceError } from "@/lib/service-error";
import { useAIProvider } from "@/lib/use-ai-provider";

type Job = {
  jobId: string; ready: boolean; status: string; completed: number; skipped: number; failed: number; total: number; elapsedMs?: number;
  currentStage?: string; currentFamilies?: number; totalCurrentFamilies?: number; currentWord?: string; prompt?: string; failures?: { word?: string; error: string }[];
};
export type UpdateScope = { seriesId?: string; listId?: string };

/** Redoing the cards with AI, one word at a time; every finished card is saved, so it can stop and go on. */
export function useCardUpdates({ seriesId, listId }: UpdateScope, onDone?: () => void) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const scoped = !!(seriesId || listId);
  const scope = seriesId ? { seriesId } : listId ? { listId } : {};
  const endpoint = `/api/vocabulary/updates${scoped ? `?${new URLSearchParams(scope as Record<string, string>)}` : ""}`;
  const [waiting, setWaiting] = useState<number | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [busy, setBusy] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [error, setError] = useState("");
  const [response, setResponse] = useState("");
  const [now, setNow] = useState(0);
  const running = useRef(false), asked = useRef<number | null>(null);
  useEffect(() => { if (!busy) return; const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [busy]);
  const read = async () => {
    try {
      const answer = await fetch(endpoint, { cache: "no-store" });
      if (!answer.ok) throw new Error("L’état des fiches n’a pas pu être lu.");
      const data = await answer.json();
      setWaiting(data.outdated);
      if (!running.current) setJob(data.job);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "État indisponible."); }
  };
  useEffect(() => {
    void read();
    return () => { running.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one state for each scope
  }, [endpoint]);
  const start = async (retry = false) => {
    running.current = true; setBusy(true); setPausing(false); setError("");
    try {
      let current = job;
      if (retry && current) current = await post<Job>("/api/vocabulary/updates", { action: "retry", jobId: current.jobId, provider });
      if (!current || (current.ready && !retry)) current = await post<Job>("/api/vocabulary/updates", { action: "create", provider, ...scope });
      setJob(current);
      let pasted = response;
      setResponse("");
      while (running.current && !current!.ready) {
        asked.current = Date.now();
        current = await post<Job>("/api/vocabulary/updates", { action: "advance", jobId: current!.jobId, provider, ...(pasted ? { response: pasted } : {}) });
        pasted = ""; asked.current = null;
        setJob(current);
        if (current.prompt) break;
      }
      if (current?.ready) { refreshWords(router); onDone?.(); window.dispatchEvent(new Event("frenchprep:cards-redone")); await read(); setJob(current); }
    } catch (cause) {
      const message = serviceError(cause instanceof Error ? cause.message : "La mise à jour s’est arrêtée. Les fiches déjà faites sont gardées.");
      running.current = false;
      await read();
      setError(message);
    } finally { asked.current = null; running.current = false; setBusy(false); setPausing(false); }
  };
  const pause = () => {
    running.current = false; setPausing(true);
    if (job?.jobId.startsWith("job-")) void post("/api/vocabulary/updates", { action: "pause", jobId: job.jobId, provider }).catch(() => undefined);
  };
  const seconds = Math.floor(((job?.elapsedMs || 0) + (busy && asked.current ? Math.max(0, now - asked.current) : 0)) / 1000);
  return { scoped, provider, ready, waiting, job, busy, pausing, error, response, setResponse, start, pause, seconds, done: job ? job.completed + job.skipped + job.failed : 0 };
}
