// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalysisSource } from "@/lib/quiz/answer-analysis";
import type { AttemptAnalysis, QuestionAnalysis } from "@/lib/server/quiz-diagnosis";
import { useAIProvider } from "@/lib/use-ai-provider";

const ENDPOINT = "/api/practice/diagnosis";
export const POLL_MS = 1500;
const OFFLINE = "L’application ne répond pas. Vérifiez qu’elle est ouverte, puis réessayez.";

type Attempt = { source: AnalysisSource; id: string };

async function send(body: object): Promise<AttemptAnalysis> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || OFFLINE);
  return data;
}

/** Starts an analysis. Used where the learner clicks and then leaves for the page that shows it. */
export function requestAnalysis(attempt: Attempt, provider: string, questionIds?: string[]) {
  return send({ action: "analyse", ...attempt, provider, ...(questionIds ? { questionIds } : {}) });
}

async function read({ source, id }: Attempt, signal?: AbortSignal): Promise<AttemptAnalysis> {
  const response = await fetch(`${ENDPOINT}?source=${source}&id=${encodeURIComponent(id)}`, { signal, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || OFFLINE);
  return data;
}

/** What's saved, read once. Free, and a failure only means no AI action is offered. */
export function useSavedAnalysis(attempt: Attempt | null | undefined) {
  const [state, setState] = useState<AttemptAnalysis | null>(null);
  const source = attempt?.source;
  const id = attempt?.id;
  useEffect(() => {
    if (!source || !id) return;
    const request = new AbortController();
    read({ source, id }, request.signal).then(setState, () => undefined);
    return () => request.abort();
  }, [source, id]);
  return state;
}

/**
 * One attempt's AI analysis on its page. Reading is free and happens on opening; only `analyse` spends,
 * and only a click calls it. A read that fails keeps what's on screen: the answers don't depend on it.
 */
export function useAttemptAnalysis(attempt: Attempt) {
  const { provider, ready } = useAIProvider();
  const [state, setState] = useState<AttemptAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const { source, id } = attempt;
  // A slow answer must not overwrite what a later click already said.
  const turn = useRef(0);

  const accept = useCallback((next: AttemptAnalysis) => {
    turn.current++;
    setState(next);
  }, []);

  useEffect(() => {
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      const mine = ++turn.current;
      try {
        const next = await read({ source, id }, request.signal);
        if (mine === turn.current) setState(next);
        if (next.working) timer = setTimeout(poll, POLL_MS);
      } catch {
        // While a job runs, keep trying: the app may only have been busy.
        if (!request.signal.aborted && workingRef.current) timer = setTimeout(poll, POLL_MS * 2);
      }
    };
    pollRef.current = () => {
      clearTimeout(timer);
      void poll();
    };
    void poll();
    return () => {
      request.abort();
      clearTimeout(timer);
      pollRef.current = () => undefined;
    };
  }, [source, id]);

  const pollRef = useRef<() => void>(() => undefined);
  const workingRef = useRef(false);
  useEffect(() => {
    workingRef.current = !!state?.working;
  }, [state?.working]);

  const analyse = useCallback(
    async (questionIds?: string[]) => {
      setError(null);
      setStopped(false);
      // The wait shows at once, before the server has answered.
      setState((current) => current && markQueued(current, questionIds));
      turn.current++;
      try {
        accept(await requestAnalysis({ source, id }, provider, questionIds));
        pollRef.current();
      } catch (reason) {
        setError(reason instanceof Error && reason.message !== "Failed to fetch" ? reason.message : OFFLINE);
        pollRef.current();
      }
    },
    [accept, id, provider, source],
  );

  const stop = useCallback(async () => {
    setError(null);
    try {
      accept(await send({ action: "stop", source, id }));
      setStopped(true);
    } catch (reason) {
      setError(reason instanceof Error && reason.message !== "Failed to fetch" ? reason.message : OFFLINE);
    }
  }, [accept, id, source]);

  return { state, error, stopped, ready, analyse, stop };
}

const askable = (question: QuestionAnalysis) => question.state === "idle" || question.state === "failed";

function markQueued(current: AttemptAnalysis, questionIds?: string[]): AttemptAnalysis {
  const asked = questionIds && new Set(questionIds);
  return {
    ...current,
    working: true,
    ended: null,
    questions: current.questions.map((question) =>
      askable(question) && (!asked || asked.has(question.questionId)) ? { ...question, state: "queued", message: null } : question,
    ),
  };
}

/** Questions a click on the main button would pay for. */
export const unanalysed = (state: AttemptAnalysis) => state.questions.filter(askable);
/** Questions an analysis can exist for at all. */
export const analysable = (state: AttemptAnalysis) =>
  state.questions.filter((question) => question.state !== "not_recorded" && question.state !== "unavailable");
