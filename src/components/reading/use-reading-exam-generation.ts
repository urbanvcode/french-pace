"use client";
import { useState } from "react";
import { post } from "@/components/ui";
import type { ExamConfig } from "@/lib/reading-exam";

const storageKey = "frenchprep-reading-exam-draft";
type Progress = { completed: number; total: number };
type GenerationReply = Progress & {
  id?: string;
  draftId: string;
  prompt?: string;
  next?: boolean;
};
export function useReadingExamGeneration() {
  const [progress, setProgress] = useState<Progress | null>(null);
  async function run(
    config: ExamConfig,
    provider: string,
    response?: string,
    onProgress?: (message: string) => void,
  ) {
    let saved: { config: string; draftId: string; completed: number } | null =
      null;
    try {
      saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    } catch {}
    const fingerprint = JSON.stringify(config);
    if (saved?.config !== fingerprint) saved = null;
    let draftId = saved?.draftId;
    let completed = saved?.completed;
    let total = 0;
    for (;;) {
      onProgress?.(
        `Création et vérification des supports${total ? ` · ${completed}/${total}` : ""}…`,
      );
      const result = await post<GenerationReply>("/api/reading/exam/generate", {
        config,
        provider,
        draftId,
        expectedUnits: completed,
        response: response || undefined,
      });
      setProgress(result);
      if (result.id) {
        try {
          localStorage.removeItem(storageKey);
        } catch {}
        return result;
      }
      draftId = result.draftId;
      completed = result.completed;
      total = result.total;
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ config: fingerprint, draftId, completed }),
        );
      } catch {}
      if (result.prompt) return result;
      response = undefined;
      onProgress?.(`Supports vérifiés · ${result.completed}/${result.total}`);
    }
  }
  function reset() {
    try {
      localStorage.removeItem(storageKey);
    } catch {}
    setProgress(null);
  }
  return { run, progress, reset };
}
