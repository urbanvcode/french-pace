// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { setSoundRecording } from "@/lib/sound-effects";
import { useEffect, useRef, useState } from "react";
import {
  AsrSettings,
  AVAILABLE_ASR_MODELS,
  DEFAULT_ASR_SETTINGS,
  getAsrSettings,
  subscribeAsrSettings,
  RECORDING_STATE_EVENT,
  STOP_RECORDING_COMMAND_EVENT,
  CANCEL_ANALYSIS_COMMAND_EVENT,
} from "@/lib/audioSettings";

export interface LogEntry {
  id: string;
  time: string;
  type: "info" | "success" | "warn" | "error";
  message: string;
}

export type RecorderStatus = "idle" | "recording" | "paused" | "transcribing";

export type VoiceRecorderOptions = {
  onTranscriptionComplete: (transcript: string, durationSec: number) => void;
  onRecordingStarted?: () => void;
  onTranscriptionProgress?: (transcript: string) => void;
  language?: string;
  maxDurationSec?: number;
  uiLang?: "fr" | "en";
};

export function formatRecorderTime(totalSec: number) {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

/**
 * The recorder's behaviour (12.8 split it from VoiceRecorder's view, unchanged): the microphone, the
 * live level, the clock, the transcription request, the window events the audio bar listens to, and
 * the diagnostic log. One fix: the recorded length is read from a ref, so the duration handed to
 * onTranscriptionComplete is the real one rather than the 0 the old closure saw.
 */
export function useVoiceRecorder({
  onTranscriptionComplete,
  onRecordingStarted,
  onTranscriptionProgress,
  language = "fr-FR",
  maxDurationSec = 300,
  uiLang = "fr",
}: VoiceRecorderOptions) {
  const [asrSettings, setAsrSettings] =
    useState<AsrSettings>(DEFAULT_ASR_SETTINGS);
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsedSec, setElapsedSecState] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const elapsedRef = useRef(0);
  const statusRef = useRef<RecorderStatus>("idle");
  statusRef.current = status;

  const setElapsedSec = (next: number | ((value: number) => number)) => {
    setElapsedSecState((value) => {
      const result = typeof next === "function" ? next(value) : next;
      elapsedRef.current = result;
      return result;
    });
  };

  const addLog = (
    message: string,
    type: "info" | "success" | "warn" | "error" = "info",
  ) => {
    const time = new Date().toLocaleTimeString("en-GB", { hour12: false });
    setLogs((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random()}`, time, type, message },
    ]);
  };

  useEffect(() => {
    setAsrSettings(getAsrSettings());
    const unsub = subscribeAsrSettings(setAsrSettings);
    return () => unsub();
  }, []);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const modelNameOf = (settings: AsrSettings) => {
    const model = AVAILABLE_ASR_MODELS.find((m) => m.id === settings.model);
    return model ? model.name : settings.engine.toUpperCase();
  };

  const announce = (detail: Record<string, unknown>) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(RECORDING_STATE_EVENT, { detail }));
    }
  };

  const handleCancelAnalysis = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setStatus("idle");
    setElapsedSec(0);
    setAudioLevel(0);
    addLog(
      uiLang === "en"
        ? "Voice analysis stopped by user"
        : "Analyse vocale arrêtée par l'utilisateur",
      "warn",
    );
    announce({ recording: false, analyzing: false });
  };

  const cleanupAudio = () => {
    announce({ recording: false });
    if (timerRef.current) clearInterval(timerRef.current);
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
    }
  };

  const stopRecording = () => {
    announce({ recording: false });
    if (
      mediaRecorderRef.current &&
      (statusRef.current === "recording" || statusRef.current === "paused" ||
        mediaRecorderRef.current.state === "recording" ||
        mediaRecorderRef.current.state === "paused")
    ) {
      setStatus("transcribing");
      mediaRecorderRef.current.stop();
    }
  };

  useEffect(() => {
    const handleStopCommand = () => {
      if (
        mediaRecorderRef.current &&
        (mediaRecorderRef.current.state === "recording" ||
          mediaRecorderRef.current.state === "paused")
      ) {
        stopRecording();
      }
    };
    const handleCancelCommand = () => {
      handleCancelAnalysis();
    };
    window.addEventListener(STOP_RECORDING_COMMAND_EVENT, handleStopCommand);
    window.addEventListener(CANCEL_ANALYSIS_COMMAND_EVENT, handleCancelCommand);
    return () => {
      window.removeEventListener(STOP_RECORDING_COMMAND_EVENT, handleStopCommand);
      window.removeEventListener(
        CANCEL_ANALYSIS_COMMAND_EVENT,
        handleCancelCommand,
      );
      cleanupAudio();
    };
    // Registered once, as before the split.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendForTranscription = async (blob: Blob) => {
    // Read at action time so a model changed in the open audio menu is used immediately.
    const liveAsrSettings = getAsrSettings();
    setAsrSettings(liveAsrSettings);
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setStatus("transcribing");
    const recordedSec = elapsedRef.current;

    announce({
      recording: false,
      analyzing: true,
      modelName: modelNameOf(liveAsrSettings),
      engine: liveAsrSettings.engine,
    });

    try {
      addLog(
        uiLang === "en"
          ? `Sending audio (${(blob.size / 1024).toFixed(1)} KB) to /api/audio/transcribe...`
          : `Envoi de l'audio (${(blob.size / 1024).toFixed(1)} Ko) à /api/audio/transcribe...`,
      );
      addLog(
        uiLang === "en"
          ? `Parameters: Engine=${liveAsrSettings.engine} | Model=${liveAsrSettings.model} | Latency=${liveAsrSettings.latencyMode}`
          : `Paramètres : Moteur=${liveAsrSettings.engine} | Modèle=${liveAsrSettings.model} | Mode=${liveAsrSettings.latencyMode}`,
      );

      const formData = new FormData();
      formData.append("file", blob, "recording.webm");
      formData.append("language", liveAsrSettings.locale || language);
      formData.append("engine", liveAsrSettings.engine);
      formData.append("model", liveAsrSettings.model);
      formData.append("latencyMode", liveAsrSettings.latencyMode);
      formData.append("device", liveAsrSettings.device);

      const res = await fetch("/api/audio/transcribe", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.success) {
        throw new Error(
          data?.error ||
            (uiLang === "en"
              ? "The transcription didn't answer. Try again in a moment."
              : "La transcription n’a pas répondu. Réessayez dans un instant."),
        );
      }

      if (data.logs) {
        const notices = String(data.logs)
          .split("\n")
          .map((l) => l.trim())
          .filter(
            (l) =>
              l.toLowerCase().includes("fallback") ||
              l.toLowerCase().includes("notice") ||
              l.toLowerCase().includes("warning"),
          );
        if (notices.length > 0) {
          addLog(`[Backend] ${notices.slice(-2).join(" | ")}`, "warn");
        }
      }

      if (data.model) {
        addLog(
          uiLang === "en"
            ? `Inference model: ${data.model} (${data.device || "cuda"}) in ${data.inference_time_sec ?? "?"}s`
            : `Modèle d'inférence : ${data.model} (${data.device || "cuda"}) en ${data.inference_time_sec ?? "?"}s`,
        );
      }

      if (data.text) {
        addLog(
          uiLang === "en"
            ? `Transcription complete (${data.text.length} chars)`
            : `Transcription terminée (${data.text.length} car.)`,
          "success",
        );
        const words = String(data.text).trim().split(/\s+/);
        if (onTranscriptionProgress && words.length > 1) {
          for (let index = 1; index <= words.length; index += 1) {
            onTranscriptionProgress(words.slice(0, index).join(" "));
            await new Promise((resolve) =>
              setTimeout(resolve, Math.min(24, Math.max(8, 500 / words.length))),
            );
          }
        }
        onTranscriptionComplete(data.text, recordedSec);
      } else {
        throw new Error(
          uiLang === "en"
            ? "Empty transcription received"
            : "Transcription vide reçue",
        );
      }
    } catch (err) {
      if (
        err instanceof Error &&
        (err.name === "AbortError" ||
          err.message.toLowerCase().includes("abort"))
      ) {
        addLog(
          uiLang === "en"
            ? "Voice analysis cancelled by user"
            : "Analyse vocale annulée par l'utilisateur",
          "warn",
        );
        return;
      }
      console.error("[VoiceRecorder] Transcription error:", err);
      const errStr =
        err instanceof Error
          ? err.message
          : uiLang === "en"
            ? "Transcription failed"
            : "Échec de la transcription";
      setErrorMsg(errStr);
      addLog(errStr, "error");
      setShowLogs(true);
    } finally {
      abortControllerRef.current = null;
      setStatus("idle");
      setElapsedSec(0);
      setAudioLevel(0);
      announce({ recording: false, analyzing: false });
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setElapsedSec(0);
    audioChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      streamRef.current = stream;

      // The live level, from the microphone itself.
      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const audioCtx = new AudioCtxClass();
      audioContextRef.current = audioCtx;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      const updateLevel = () => {
        if (!analyserRef.current) return;
        const data = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        animFrameRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      addLog(
        uiLang === "en"
          ? "Microphone stream opened (16kHz mono, echo cancellation active)"
          : "Flux microphone ouvert (16kHz mono, réduction de bruit activée)",
      );
      addLog(
        uiLang === "en"
          ? `MediaRecorder initialized with ${mimeType}`
          : `MediaRecorder armé avec le codec ${mimeType}`,
      );
      addLog(
        uiLang === "en"
          ? `Target engine: ${asrSettings.engine} | Model: ${asrSettings.model}`
          : `Moteur cible : ${asrSettings.engine} | Modèle : ${asrSettings.model}`,
      );

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        setSoundRecording(false);
        cleanupAudio();
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        addLog(
          uiLang === "en"
            ? `Audio capture complete: ${formatRecorderTime(elapsedRef.current)} (${(audioBlob.size / 1024).toFixed(1)} KB)`
            : `Capture audio terminée : ${formatRecorderTime(elapsedRef.current)} (${(audioBlob.size / 1024).toFixed(1)} Ko)`,
        );
        await sendForTranscription(audioBlob);
      };

      setSoundRecording(true); // no interface sound lands in a recording
      recorder.start(250); // collect 250ms slices
      setStatus("recording");
      onRecordingStarted?.();
      announce({
        recording: true,
        modelName: modelNameOf(asrSettings),
        engine: asrSettings.engine,
      });

      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => {
          if (prev + 1 >= maxDurationSec) {
            stopRecording();
            return maxDurationSec;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      console.error("[VoiceRecorder] Microphone access error:", err);
      const msg =
        uiLang === "en"
          ? "Cannot access microphone. Please grant microphone permissions in your browser."
          : "Impossible d'accéder au microphone. Veuillez autoriser l'accès.";
      setErrorMsg(msg);
      addLog(msg, "error");
      setShowLogs(true);
      setStatus("idle");
    }
  };

  const pauseRecording = () => {
    if (mediaRecorderRef.current && status === "recording") {
      mediaRecorderRef.current.pause();
      setStatus("paused");
      setAudioLevel(0);
      addLog(
        uiLang === "en"
          ? `Recording paused at ${formatRecorderTime(elapsedSec)}`
          : `Enregistrement en pause à ${formatRecorderTime(elapsedSec)}`,
        "warn",
      );
      if (timerRef.current) clearInterval(timerRef.current);
      announce({ recording: false });
    }
  };

  const resumeRecording = () => {
    if (mediaRecorderRef.current && status === "paused") {
      mediaRecorderRef.current.resume();
      setStatus("recording");
      addLog(
        uiLang === "en"
          ? `Recording resumed at ${formatRecorderTime(elapsedSec)}`
          : `Reprise de l'enregistrement à ${formatRecorderTime(elapsedSec)}`,
      );
      announce({
        recording: true,
        modelName: modelNameOf(asrSettings),
        engine: asrSettings.engine,
      });
      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    }
  };

  return {
    asrSettings,
    modelName:
      AVAILABLE_ASR_MODELS.find((m) => m.id === asrSettings.model)?.name ||
      asrSettings.engine,
    status,
    elapsedSec,
    audioLevel,
    errorMsg,
    logs,
    clearLogs: () => setLogs([]),
    showLogs,
    setShowLogs,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    cancel: handleCancelAnalysis,
  };
}

export type VoiceRecorderState = ReturnType<typeof useVoiceRecorder>;
