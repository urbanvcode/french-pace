// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useSavedText } from "@/lib/use-saved-text";
import { useEffect, useState } from "react";
import { playFrenchAudio } from "@/lib/audioSettings";
import { useAIProvider } from "@/lib/use-ai-provider";

export type SpeakingTask = {
  id: string;
  type: string;
  level: string;
  title: string;
  scenario: string;
  prepMinutes: number;
  speakMinutes: number;
  tips: string[];
  continuationTopics?: string[];
  coachActions?: Array<{ label: string; intent: string }>;
  responseStructure?: Array<{ step: string; purpose: string }>;
  openingLine?: string;
  openingSuggestions?: Array<{
    french: string;
    english?: string;
    tags: string[];
  }>;
};

export type Evaluation = {
  cefrEstimated: string;
  score: number;
  verdict: string;
  strengths: string[];
  weaknesses: string[];
  connectorsUsed: string[];
  suggestedConnectors: string[];
  nativeModelResponse: string;
  pedagogicalAdvice: string;
};

export function formatClock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function formatMinutes(minutes: number) {
  const seconds = Math.round(minutes * 60);
  const wholeMinutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return remainingSeconds
    ? `${wholeMinutes} min ${remainingSeconds} s`
    : `${wholeMinutes} min`;
}

/**
 * Everything the speaking lesson knows, whatever its layout (12.8): the preparation clock, the soft
 * speaking clock, the answer's transcript and its evaluation, and the model answer's playback. The
 * behaviour is the one SpeakingLessonSession had before 12.8, moved here unchanged.
 */
export function useSpeakingLesson(task: SpeakingTask) {
  const { provider } = useAIProvider();
  const [transcript, setTranscriptState, forgetTranscript] = useSavedText(`speaking:${task.id}`);
  const [durationSec, setDurationSec] = useState(0);
  const [remaining, setRemaining] = useState(task.prepMinutes * 60);
  const [prepRunning, setPrepRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [playingModel, setPlayingModel] = useState(false);
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [timerStarted, setTimerStarted] = useState(false);
  const [timerActive, setTimerActive] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [conversationEnded, setConversationEnded] = useState(false);
  /** Counts finished sessions, so a finish mark plays once each time. */
  const [finishes, setFinishes] = useState(0);

  const isInteractive =
    !task.type.includes("Tâche 3") && !task.type.includes("opinion");
  const prepTotal = Math.round(task.prepMinutes * 60);
  const targetSeconds = Math.round(task.speakMinutes * 60);
  const overtimeSeconds = Math.max(0, elapsedSeconds - targetSeconds);

  useEffect(() => {
    if (!prepRunning || remaining <= 0) {
      if (remaining <= 0) setPrepRunning(false);
      return;
    }
    const timer = window.setTimeout(
      () => setRemaining((value) => value - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [prepRunning, remaining]);

  useEffect(() => {
    if (!timerEnabled || !timerActive) return;
    const timer = window.setInterval(
      () => setElapsedSeconds((value) => value + 1),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [timerEnabled, timerActive]);

  function startSoftTimer() {
    setPrepRunning(false);
    setTimerStarted(true);
    setTimerActive(true);
    setConversationEnded(false);
  }

  function finishSoftTimer(finalSeconds?: number) {
    if (typeof finalSeconds === "number") setElapsedSeconds(finalSeconds);
    setTimerActive(false);
    setConversationEnded(true);
    setFinishes((value) => value + 1);
  }

  function resumeConversation() {
    setConversationEnded(false);
    setTimerActive(timerEnabled);
  }

  function resetPrep() {
    setPrepRunning(false);
    setRemaining(prepTotal);
  }

  function setTranscript(text: string) {
    setTranscriptState(text);
    setEvaluation(null);
  }

  function recordingDone(text: string, duration: number) {
    setTranscriptState(text);
    setDurationSec(duration);
    setEvaluation(null);
    finishSoftTimer(duration);
  }

  async function evaluate() {
    if (transcript.trim().length < 5) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/speaking/evaluate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          promptId: task.id,
          taskTitle: task.title,
          taskPrompt: task.scenario,
          transcript,
          durationSec,
          targetLevel: task.level,
          provider,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "L’évaluation a échoué.");
      setEvaluation(result.evaluation);
      forgetTranscript();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "L’évaluation a échoué.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function listenToModel() {
    if (!evaluation || playingModel) return;
    setPlayingModel(true);
    await playFrenchAudio(evaluation.nativeModelResponse, {
      source: { title: "Réponse modèle" },
      onEnded: () => setPlayingModel(false),
      onError: () => setPlayingModel(false),
    });
  }

  return {
    task,
    isInteractive,
    prep: {
      total: prepTotal,
      remaining,
      running: prepRunning,
      toggle: () => setPrepRunning((value) => !value),
      reset: resetPrep,
    },
    speak: {
      elapsed: elapsedSeconds,
      target: targetSeconds,
      overtime: overtimeSeconds,
      enabled: timerEnabled,
      toggleEnabled: () => setTimerEnabled((enabled) => !enabled),
      started: timerStarted,
      ended: conversationEnded,
      finishes,
      start: startSoftTimer,
      finish: finishSoftTimer,
      resume: resumeConversation,
    },
    answer: {
      transcript,
      setTranscript,
      durationSec,
      recordingDone,
      busy,
      error,
      evaluation,
      evaluate,
      playingModel,
      listenToModel,
    },
  };
}

export type SpeakingLesson = ReturnType<typeof useSpeakingLesson>;
