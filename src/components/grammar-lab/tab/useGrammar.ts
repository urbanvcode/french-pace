// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { LabHistoryItem } from "@/lib/grammar-lab/history";
import type { GrammarHome } from "@/lib/server/grammar-home";
import { useAIProvider } from "@/lib/use-ai-provider";
import { studioId } from "./shared";

const LESSONS = "/api/grammar-lab/studio/lessons";
const said = (cause: unknown, otherwise: string) => (cause instanceof Error ? cause.message : otherwise);

/** The tab's lessons, and what can be done with them: made, made again, deleted. */
export function useGrammar(first: GrammarHome) {
  const { provider, ready } = useAIProvider(), { confirm, confirmDialog } = useConfirmDialog();
  const [home, setHome] = useState(first), [working, setWorking] = useState<Record<string, "again" | "delete">>({}), [error, setError] = useState(""), [preparing, setPreparing] = useState(false), again = useRef(new Map<string, string>());
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/grammar-lab?view=home", { cache: "no-store" });
      if (response.ok) setHome(await response.json());
    } catch { /* the lessons already shown stay */ }
  }, []);
  useEffect(() => setHome(first), [first]);
  // Lessons are prepared in the AI queue: say so, and list a lesson once it is ready.
  useEffect(() => {
    let completed: Set<string> | null = null;
    const update = (event: Event) => {
      const jobs = ((event as CustomEvent<{ id: string; label?: string; status: string }[]>).detail || []).filter((job) => /studio/i.test(job.label || ""));
      const done = new Set(jobs.filter((job) => job.status === "completed").map((job) => job.id));
      if (completed && [...done].some((id) => !completed!.has(id))) void refresh();
      completed = done;
      setPreparing(jobs.some((job) => ["queued", "processing", "pausing", "paused"].includes(job.status)));
    };
    window.addEventListener("frenchprep:ai-queue-status", update);
    return () => window.removeEventListener("frenchprep:ai-queue-status", update);
  }, [refresh]);
  const during = async (item: LabHistoryItem, doing: "again" | "delete", task: () => Promise<void>, otherwise: string) => {
    setWorking((all) => ({ ...all, [item.id]: doing }));
    setError("");
    try { await task(); await refresh(); } catch (cause) { setError(said(cause, otherwise)); } finally { setWorking(({ [item.id]: _, ...rest }) => rest); }
  };
  /** A lesson made again replaces the saved one; a retry is the same request, never a second lesson. */
  const remake = (item: LabHistoryItem) => during(item, "again", async () => {
    if (item.format === "lab") return void (await post(`/api/grammar-lab/${item.id}/revision`, { revisionId: item.revisionId, mode: "full", provider }));
    const requestId = again.current.get(item.id) ?? crypto.randomUUID();
    again.current.set(item.id, requestId);
    await post(`${LESSONS}/generate`, { topic: item.title, level: item.level, context: "", provider, replacementSource: { id: studioId(item.id), format: item.format }, requestId });
    again.current.delete(item.id);
  }, "La version précédente est conservée.");
  const remove = async (item: LabHistoryItem) => {
    if (!(await confirm({ title: "Supprimer cette leçon ?", message: `${item.title} : ses versions et ses réponses seront également supprimées.`, confirmLabel: "Supprimer la leçon", destructive: true }))) return;
    const [url, body] = item.format === "original" ? ["/api/library", { items: [{ id: item.id, kind: "grammar", entity: "grammarLesson" }] }] : item.format === "lab" ? [`/api/grammar-lab/${item.id}`, { revisionId: item.revisionId }] : [LESSONS, { id: studioId(item.id) }];
    await during(item, "delete", async () => {
      const response = await fetch(url as string, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), data = await response.json();
      if (!response.ok) throw new Error(data.error);
    }, "La suppression a échoué.");
  };
  const create = async (request: { topic: string; topicId?: string; level: string; context: string; requestId: string }) => (await post<{ lesson: { id: string } }>(`${LESSONS}/generate`, { ...request, provider })).lesson.id;
  return { ...home, ready, working, error, preparing, refresh, remake, remove, create, confirmDialog };
}
export type Grammar = ReturnType<typeof useGrammar>;
