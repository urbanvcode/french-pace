// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import { post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { WordDetails } from "@/lib/vocabulary";

export type SeriesRequest = { theme: string; count: number; focus: string | null; instructions?: string; /** Words of an activity: always in the series. */ required?: string[] };
type Answer = { prompt?: string; words?: WordDetails[]; draftId?: string; ready?: boolean; completed?: number; total?: number; preparedWords?: number; phase?: "words" | "families"; making?: { word: string; done: boolean }[] };
export type SeriesJob = { request: SeriesRequest; state: "busy" | "ready" | "failed" | "manual"; draftId?: string; making: { word: string; done: boolean }[]; prepared: number; phase: "words" | "families"; words: WordDetails[]; prompt?: string; error?: string };
const DIRECT = ["gemini", "anthropic", "openai", "openrouter", "gemini-cli", "codex-cli"];
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };

/** A series being made: asked for, prepared word by word (it goes on by itself), then kept. */
export function useSeriesMaker(onSaved: (id: string) => void | Promise<void>) {
  const { provider, ready } = useAIProvider();
  const [direct, setDirect] = useState<string | null>(null);
  const [job, setJob] = useState<SeriesJob | null>(null);
  const [saving, setSaving] = useState(false);
  const run = useRef(0);
  useEffect(() => {
    void fetch("/api/providers").then((answer) => answer.json()).then((all: { id: string; configured: boolean }[]) => setDirect(DIRECT.find((id) => all.some((item) => item.id === id && item.configured)) ?? "manual")).catch(() => setDirect("manual"));
    return () => { run.current++; };
  }, []);
  const used = provider === "manual" ? direct : provider;
  const start = async (request: SeriesRequest, from?: SeriesJob, response?: string) => {
    if (!used) return;
    const mine = ++run.current;
    const base: SeriesJob = { request, state: "busy", draftId: from?.draftId, making: from?.making ?? [], prepared: from?.prepared ?? 0, phase: from?.phase ?? "words", words: [] };
    let draftId = from?.draftId;
    const show = (next: Partial<SeriesJob>) => { if (run.current === mine) setJob((old) => ({ ...(old ?? base), ...next })); };
    const progress = (answer: Answer) => ({ draftId: answer.draftId, making: answer.making ?? [], prepared: answer.preparedWords ?? 0, phase: answer.phase ?? "words" });
    setJob(base);
    try {
      let answer = await post<Answer>("/api/vocabulary/daily", { dateKey: today(), focus: request.focus, theme: request.theme, instructions: request.instructions, requiredWords: request.required, count: request.count, provider: used, response, previewOnly: true, draftId });
      while (run.current === mine && answer.draftId && !answer.ready && !answer.prompt) {
        draftId = answer.draftId;
        show(progress(answer));
        answer = await post<Answer>("/api/vocabulary/daily", { dateKey: today(), provider: used, previewOnly: true, draftId });
      }
      if (run.current !== mine) return;
      if (answer.draftId) draftId = answer.draftId;
      if (answer.prompt) { show({ ...progress(answer), state: "manual", prompt: answer.prompt }); return; }
      const words = answer.words ?? [];
      if (!words.length) throw new Error("L’IA n’a renvoyé aucun mot. Réessayez avec un autre sujet.");
      if (words.length !== request.count) throw new Error(`L’IA a proposé ${words.length} mots au lieu de ${request.count}. Réessayez pour avoir une série complète.`);
      show({ state: "ready", words, draftId: undefined });
    } catch (cause) { show({ state: "failed", draftId, error: cause instanceof Error ? cause.message : "La série n’a pas pu être préparée." }); }
  };
  const save = async (words: WordDetails[]) => {
    if (!job || !words.length) return;
    setSaving(true);
    try {
      const { id } = await post<{ id: string }>("/api/vocabulary/daily", { dateKey: today(), theme: job.request.theme, instructions: job.request.instructions, requiredWords: job.request.required, count: words.length, provider: used, words: { words } });
      await onSaved(id);
      setJob(null);
    } catch (cause) { setJob((old) => old && { ...old, error: cause instanceof Error ? cause.message : "La série n’a pas pu être enregistrée." }); } finally { setSaving(false); }
  };
  return { job, saving, ready: ready && !!used, manual: used === "manual", start, save, forget: () => { run.current++; setJob(null); } };
}
export type SeriesMaker = ReturnType<typeof useSeriesMaker>;
