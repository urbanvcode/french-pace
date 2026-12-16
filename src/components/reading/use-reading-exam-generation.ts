// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState } from "react";
import { post } from "@/components/ui";
import { makeBlueprint, type ExamConfig } from "@/lib/reading-exam";

const storageKey = "frenchprep-reading-exam-draft";
type Progress = {
  completed: number;
  total: number;
  questionsCompleted: number;
  questionsTotal: number;
};
type GenerationReply = Pick<Progress, "completed" | "total"> & {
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
    const blueprint = makeBlueprint(config);
    const questionTotal = blueprint.reduce((sum, unit) => sum + unit.count, 0);
    const progressLabel = (count: number) =>
      `${blueprint.slice(0, count).reduce((sum, unit) => sum + unit.count, 0)}/${questionTotal} questions · ${count}/${blueprint.length} unités de lecture`;
    if (saved?.config !== fingerprint) saved = null;
    let draftId = saved?.draftId;
    let completed = saved?.completed;
    setProgress({
      completed: completed || 0,
      total: blueprint.length,
      questionsCompleted: blueprint
        .slice(0, completed || 0)
        .reduce((sum, unit) => sum + unit.count, 0),
      questionsTotal: questionTotal,
    });
    for (;;) {
      onProgress?.(
        `Création et vérification · ${progressLabel(completed || 0)}…`,
      );
      const result = await post<GenerationReply>("/api/reading/exam/generate", {
        config,
        provider,
        draftId,
        expectedUnits: completed,
        response: response || undefined,
      });
      setProgress({
        ...result,
        questionsCompleted: blueprint
          .slice(0, result.completed)
          .reduce((sum, unit) => sum + unit.count, 0),
        questionsTotal: questionTotal,
      });
      if (result.id) {
        try {
          localStorage.removeItem(storageKey);
        } catch {}
        return result;
      }
      draftId = result.draftId;
      completed = result.completed;
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ config: fingerprint, draftId, completed }),
        );
      } catch {}
      if (result.prompt) return result;
      response = undefined;
      onProgress?.(`Vérification · ${progressLabel(result.completed)}`);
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
