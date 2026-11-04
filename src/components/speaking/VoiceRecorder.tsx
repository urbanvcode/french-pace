"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Mic,
  Square,
  Pause,
  Play,
  Loader2,
  Terminal,
  ChevronDown,
  ChevronUp,
  Trash2,
  XCircle,
} from "lucide-react";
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

interface LogEntry {
  id: string;
  time: string;
  type: "info" | "success" | "warn" | "error";
  message: string;
}

interface VoiceRecorderProps {
  onTranscriptionComplete: (transcript: string, durationSec: number) => void;
  onRecordingStarted?: () => void;
  onTranscriptionProgress?: (transcript: string) => void;
  language?: string;
  maxDurationSec?: number;
  uiLang?: "fr" | "en";
  compact?: boolean;
  detailsOpen?: boolean;
  onDetailsOpenChange?: (open: boolean) => void;
  detailsExtra?: ReactNode;
}

export default function VoiceRecorder({
  onTranscriptionComplete,
  onRecordingStarted,
  onTranscriptionProgress,
  language = "fr-FR",
  maxDurationSec = 300, // 5 minutes max
  uiLang = "fr",
  compact = false,
  detailsOpen,
  onDetailsOpenChange,
  detailsExtra,
}: VoiceRecorderProps) {
  const [asrSettings, setAsrSettings] =
    useState<AsrSettings>(DEFAULT_ASR_SETTINGS);
  const [status, setStatus] = useState<
    "idle" | "recording" | "paused" | "transcribing"
  >("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [waveBars, setWaveBars] = useState<number[]>(new Array(32).fill(6));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [internalDetailsOpen, setInternalDetailsOpen] = useState(!compact);
  const isExpanded = detailsOpen ?? internalDetailsOpen;
  const setDetailsOpen = (open: boolean) => {
    if (detailsOpen === undefined) setInternalDetailsOpen(open);
    onDetailsOpenChange?.(open);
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

  const handleCancelAnalysis = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setStatus("idle");
    setElapsedSec(0);
    setAudioLevel(0);
    setWaveBars(new Array(32).fill(6));
    addLog(
      uiLang === "en"
        ? "Voice analysis stopped by user"
        : "Analyse vocale arrêtée par l'utilisateur",
      "warn",
    );
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(RECORDING_STATE_EVENT, {
          detail: { recording: false, analyzing: false },
        }),
      );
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
      window.removeEventListener(
        STOP_RECORDING_COMMAND_EVENT,
        handleStopCommand,
      );
      window.removeEventListener(
        CANCEL_ANALYSIS_COMMAND_EVENT,
        handleCancelCommand,
      );
      cleanupAudio();
    };
  }, []);

  const cleanupAudio = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(RECORDING_STATE_EVENT, {
          detail: { recording: false },
        }),
      );
    }
    if (timerRef.current) clearInterval(timerRef.current);
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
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

      // Audio analysis for live visualizer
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

      let tick = 0;
      const updateLevel = () => {
        if (!analyserRef.current) return;
        const data = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        const level = Math.min(100, Math.round((avg / 128) * 100));
        setAudioLevel(level);

        tick += 0.2;
        // Generate 32 bars with combined audio frequency response + gentle ambient sine wave
        const bars: number[] = [];
        const step = Math.max(1, Math.floor(data.length / 32));
        for (let i = 0; i < 32; i++) {
          const raw = data[i * step] || 0;
          const ambient = Math.sin(tick + i * 0.45) * 4 + 6;
          const speechBoost = (raw / 255) * 28;
          const height = Math.max(4, Math.min(36, ambient + speechBoost));
          bars.push(Math.round(height));
        }
        setWaveBars(bars);
        animFrameRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();

      // Setup MediaRecorder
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
        cleanupAudio();
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        addLog(
          uiLang === "en"
            ? `Audio capture complete: ${formatTime(elapsedSec)} (${(audioBlob.size / 1024).toFixed(1)} KB)`
            : `Capture audio terminée : ${formatTime(elapsedSec)} (${(audioBlob.size / 1024).toFixed(1)} Ko)`,
        );
        await sendForTranscription(audioBlob);
      };

      recorder.start(250); // collect 250ms slices
      setStatus("recording");
      onRecordingStarted?.();

      const curModel = AVAILABLE_ASR_MODELS.find(
        (m) => m.id === asrSettings.model,
      );
      const modelName = curModel
        ? curModel.name
        : asrSettings.engine.toUpperCase();
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(RECORDING_STATE_EVENT, {
            detail: {
              recording: true,
              modelName,
              engine: asrSettings.engine,
            },
          }),
        );
      }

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
      addLog(
        uiLang === "en"
          ? `Recording paused at ${formatTime(elapsedSec)}`
          : `Enregistrement en pause à ${formatTime(elapsedSec)}`,
        "warn",
      );
      if (timerRef.current) clearInterval(timerRef.current);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(RECORDING_STATE_EVENT, {
            detail: { recording: false },
          }),
        );
      }
    }
  };

  const resumeRecording = () => {
    if (mediaRecorderRef.current && status === "paused") {
      mediaRecorderRef.current.resume();
      setStatus("recording");
      addLog(
        uiLang === "en"
          ? `Recording resumed at ${formatTime(elapsedSec)}`
          : `Reprise de l'enregistrement à ${formatTime(elapsedSec)}`,
      );
      const curModel = AVAILABLE_ASR_MODELS.find(
        (m) => m.id === asrSettings.model,
      );
      const modelName = curModel
        ? curModel.name
        : asrSettings.engine.toUpperCase();
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(RECORDING_STATE_EVENT, {
            detail: {
              recording: true,
              modelName,
              engine: asrSettings.engine,
            },
          }),
        );
      }
      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    }
  };

  const stopRecording = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(RECORDING_STATE_EVENT, {
          detail: { recording: false },
        }),
      );
    }
    if (
      mediaRecorderRef.current &&
      (status === "recording" || status === "paused")
    ) {
      setStatus("transcribing");
      mediaRecorderRef.current.stop();
    }
  };

  const sendForTranscription = async (blob: Blob) => {
    // Read at action time so a model changed in the open audio menu is used immediately.
    const liveAsrSettings = getAsrSettings();
    setAsrSettings(liveAsrSettings);
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setStatus("transcribing");

    const curModel = AVAILABLE_ASR_MODELS.find(
      (m) => m.id === liveAsrSettings.model,
    );
    const modelName = curModel
      ? curModel.name
      : liveAsrSettings.engine.toUpperCase();
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(RECORDING_STATE_EVENT, {
          detail: {
            recording: false,
            analyzing: true,
            modelName,
            engine: liveAsrSettings.engine,
          },
        }),
      );
    }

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
              ? `Server error (${res.status})`
              : `Erreur serveur (${res.status})`),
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
              setTimeout(
                resolve,
                Math.min(24, Math.max(8, 500 / words.length)),
              ),
            );
          }
        }
        onTranscriptionComplete(data.text, elapsedSec);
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
      setWaveBars(new Array(32).fill(6));
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(RECORDING_STATE_EVENT, {
            detail: { recording: false, analyzing: false },
          }),
        );
      }
    }
  };

  const formatTime = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  if (compact && !isExpanded) {
    return (
      <div
        className="compact-voice-recorder"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0.45rem 0.85rem",
          borderRadius: "8px",
          background:
            status === "recording"
              ? "rgba(239, 68, 68, 0.05)"
              : "var(--surface, #ffffff)",
          border:
            status === "recording"
              ? "1.5px solid #ef4444"
              : "1px solid var(--border, #e2e8f0)",
          gap: "0.75rem",
          transition: "all 0.2s ease",
          width: "100%",
        }}
      >
        {status === "idle" && (
          <>
            <div className="row align-center gap-sm">
              <button
                type="button"
                onClick={startRecording}
                className="button primary small app-tooltip-trigger"
                aria-label={
                  uiLang === "en" ? "Record voice" : "Parler au micro"
                }
                data-tooltip={
                  uiLang === "en" ? "Record voice" : "Parler au micro"
                }
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "0.35rem 0.85rem",
                  borderRadius: "20px",
                  fontSize: "0.82rem",
                  fontWeight: 600,
                }}
              >
                <Mic size={15} />
              </button>
              <span className="small muted" style={{ fontSize: "0.75rem" }}>
                {AVAILABLE_ASR_MODELS.find((m) => m.id === asrSettings.model)
                  ?.name || "Nemotron 3.5"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setDetailsOpen(true)}
              className="button ghost small app-tooltip-trigger"
              aria-expanded={isExpanded}
              aria-label={
                uiLang === "en"
                  ? "Expand detailed visualizer and diagnostics"
                  : "Développer l’enregistreur et les diagnostics"
              }
              data-tooltip={
                uiLang === "en"
                  ? "Expand detailed visualizer and diagnostics"
                  : "Développer l’enregistreur et les diagnostics"
              }
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                fontSize: "0.72rem",
                padding: "3px 8px",
                color: "var(--text-muted, #64748b)",
              }}
            >
              <ChevronDown size={14} />
            </button>
          </>
        )}

        {status === "recording" && (
          <>
            <div className="row align-center gap-sm" style={{ flex: 1 }}>
              <span
                className="speaking-recording-mic"
                aria-label={
                  uiLang === "en" ? "Recording" : "Enregistrement en cours"
                }
              >
                <Mic size={15} />
              </span>
              <div className="row align-center gap-xs">
                <span
                  className="global-audio-pulse-dot"
                  style={{ width: 8, height: 8, background: "#ef4444" }}
                />
                <b
                  style={{
                    color: "#ef4444",
                    fontSize: "0.85rem",
                    fontFamily: "monospace",
                  }}
                >
                  {formatTime(elapsedSec)}
                </b>
              </div>

              {/* Animated mini sound wave (16 bars) */}
              <div
                role="meter"
                aria-label={uiLang === "en" ? "Audio level" : "Niveau audio"}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={audioLevel}
                style={{
                  display: "flex",
                  alignItems: "flex-end",
                  gap: 2.5,
                  height: 20,
                  maxWidth: 140,
                  flex: 1,
                }}
              >
                {waveBars.slice(0, 16).map((h, i) => (
                  <div
                    key={i}
                    style={{
                      flex: 1,
                      height: `${Math.max(4, Math.min(20, h * 0.55))}px`,
                      background:
                        audioLevel > 15 ? "#ef4444" : "var(--accent, #6366f1)",
                      borderRadius: 1,
                      transition: "height 0.05s ease",
                    }}
                  />
                ))}
              </div>

              <span className="small muted" style={{ fontSize: "0.72rem" }}>
                {audioLevel}%
              </span>
            </div>

            <div className="row align-center gap-xs">
              <button
                type="button"
                onClick={pauseRecording}
                className="button ghost small app-tooltip-trigger"
                aria-label={
                  uiLang === "en" ? "Pause recording" : "Mettre en pause"
                }
                data-tooltip={
                  uiLang === "en" ? "Pause recording" : "Mettre en pause"
                }
                style={{ padding: "0.3rem 0.5rem" }}
              >
                <Pause size={13} />
              </button>
              <button
                type="button"
                onClick={stopRecording}
                className="button danger small app-tooltip-trigger"
                aria-label={
                  uiLang === "en"
                    ? "Finish recording"
                    : "Terminer l’enregistrement"
                }
                data-tooltip={
                  uiLang === "en"
                    ? "Finish recording"
                    : "Terminer l’enregistrement"
                }
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "0.3rem 0.75rem",
                  borderRadius: "6px",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                }}
              >
                <Square size={13} />
              </button>
              <button
                type="button"
                onClick={handleCancelAnalysis}
                className="button ghost small app-tooltip-trigger"
                aria-label={
                  uiLang === "en"
                    ? "Cancel recording"
                    : "Annuler l’enregistrement"
                }
                data-tooltip={
                  uiLang === "en"
                    ? "Cancel recording"
                    : "Annuler l’enregistrement"
                }
                style={{ padding: "0.3rem 0.45rem", color: "#94a3b8" }}
              >
                <XCircle size={14} />
              </button>
            </div>
          </>
        )}

        {status === "paused" && (
          <>
            <div className="row align-center gap-sm">
              <span
                className="badge small"
                style={{ background: "#fef3c7", color: "#92400e" }}
              >
                En pause ({formatTime(elapsedSec)})
              </span>
            </div>
            <div className="row align-center gap-xs">
              <button
                type="button"
                onClick={resumeRecording}
                className="button primary small"
                style={{ padding: "0.3rem 0.6rem" }}
              >
                <Play size={13} /> Reprendre
              </button>
              <button
                type="button"
                onClick={stopRecording}
                className="button danger small"
                style={{ padding: "0.3rem 0.6rem" }}
              >
                <Square size={13} /> Terminer
              </button>
              <button
                type="button"
                onClick={handleCancelAnalysis}
                className="button ghost small"
                style={{ padding: "0.3rem 0.45rem" }}
              >
                <XCircle size={14} />
              </button>
            </div>
          </>
        )}

        {status === "transcribing" && (
          <div className="row between align-center" style={{ width: "100%" }}>
            <div className="row align-center gap-xs small muted">
              <Loader2 size={14} className="spin accent" />
              <span>
                {uiLang === "en"
                  ? "Transcribing (Nemotron 3.5)..."
                  : "Transcription Nemotron 3.5 en cours…"}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCancelAnalysis}
              className="button ghost small app-tooltip-trigger"
              data-tooltip={
                uiLang === "en" ? "Stop analysis" : "Arrêter l’analyse"
              }
              style={{
                color: "#ef4444",
                padding: "2px 6px",
                fontSize: "0.72rem",
              }}
            >
              <XCircle size={13} /> Annuler
            </button>
          </div>
        )}
      </div>
    );
  }

  const expandedRecorder = (
    <div
      className={compact ? "compact-voice-recorder expanded" : undefined}
      style={{
        ...(compact
          ? {
              position: "absolute" as const,
              bottom: "calc(100% + 12px)",
              zIndex: 60,
              width: "min(900px, calc(100vw - 40px))",
              maxWidth: "calc(100vw - 32px)",
            }
          : {}),
        padding: "1.25rem",
        borderRadius: "10px",
        background: "var(--surface, #fff)",
        border: "1.5px solid var(--border, #e2e8f0)",
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
      }}
    >
      <div className="row between align-center">
        <div className="row align-center gap-sm">
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              background:
                status === "recording"
                  ? "#ef4444"
                  : status === "paused"
                    ? "#f59e0b"
                    : "#94a3b8",
              boxShadow: status === "recording" ? "0 0 10px #ef4444" : "none",
              transition: "all 0.2s ease",
            }}
          />
          <span style={{ fontWeight: 600, fontSize: "0.95rem" }}>
            {status === "recording" &&
              (uiLang === "en"
                ? "Recording in progress..."
                : "Enregistrement en cours...")}
            {status === "paused" &&
              (uiLang === "en"
                ? "Recording paused"
                : "Enregistrement en pause")}
            {status === "transcribing" &&
              (uiLang === "en"
                ? "AI ASR Transcription in progress (GPU)..."
                : "Transcription IA en cours sur GPU...")}
            {status === "idle" &&
              (uiLang === "en" ? "Ready to record" : "Prêt à enregistrer")}
          </span>
        </div>

        <div className="row align-center gap-xs">
          <span
            className="badge"
            style={{ fontFamily: "monospace", fontSize: "0.95rem" }}
          >
            {formatTime(elapsedSec)}
          </span>
        </div>
      </div>

      {compact && detailsExtra}

      {/* Dynamic Animated Waveform & Visualizer */}
      <div
        style={{
          minHeight: 52,
          background: "var(--surface-sunken, #f8fafc)",
          borderRadius: 8,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          padding: "0.65rem 1rem",
          overflow: "hidden",
          border:
            status === "recording"
              ? "1px solid rgba(239, 68, 68, 0.4)"
              : "1px solid var(--border, #e2e8f0)",
          transition: "all 0.2s ease",
        }}
      >
        {status === "transcribing" ? (
          <div
            className="row between align-center"
            style={{ width: "100%", padding: "0 4px" }}
          >
            <div className="row align-center gap-sm small muted">
              <Loader2 size={16} className="spin accent" />
              <span>
                {uiLang === "en"
                  ? "ASR Model analyzing your French audio response (RTX 5090)..."
                  : "Le modèle ASR analyse votre réponse orale en français (RTX 5090)..."}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCancelAnalysis}
              className="button ghost small"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                color: "#ef4444",
                borderColor: "rgba(239, 68, 68, 0.35)",
                padding: "3px 9px",
                fontSize: "0.75rem",
                borderRadius: 4,
              }}
            >
              <XCircle size={13} />
              <span>{uiLang === "en" ? "Cancel" : "Annuler"}</span>
            </button>
          </div>
        ) : status === "recording" ? (
          <>
            <div
              className="row between align-center"
              style={{ width: "100%", padding: "0 4px" }}
            >
              <span
                className="small"
                style={{
                  color: "#ef4444",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: "0.75rem",
                  letterSpacing: "0.03em",
                }}
              >
                <span
                  className="global-audio-pulse-dot"
                  style={{ width: 8, height: 8 }}
                />
                {uiLang === "en"
                  ? "LIVE MICROPHONE CAPTURE"
                  : "CAPTURE MICROPHONE EN DIRECT"}
              </span>
              <span
                className="small muted"
                style={{ fontSize: "0.72rem", fontFamily: "monospace" }}
              >
                {uiLang === "en"
                  ? `Input Level: ${audioLevel}%`
                  : `Niveau d'entrée : ${audioLevel}%`}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                justifyContent: "center",
                gap: 3.5,
                height: 36,
                width: "100%",
                paddingTop: 4,
              }}
            >
              {waveBars.map((height, i) => (
                <div
                  key={i}
                  style={{
                    flex: "1 1 0px",
                    maxWidth: 7,
                    height: `${height}px`,
                    background:
                      audioLevel > 15
                        ? "linear-gradient(180deg, #f43f5e 0%, #6366f1 100%)"
                        : "linear-gradient(180deg, #818cf8 0%, #4f46e5 100%)",
                    borderRadius: 3,
                    transition: "height 0.06s ease, background 0.15s ease",
                  }}
                />
              ))}
            </div>
          </>
        ) : (
          <span className="small muted">
            {uiLang === "en"
              ? "Press the microphone button to start recording your response"
              : "Appuyez sur le micro pour parler en français"}
          </span>
        )}
      </div>

      {/* Control buttons */}
      <div
        className="row between align-center"
        style={{ flexWrap: "wrap", gap: "0.5rem" }}
      >
        <div className="row gap-sm">
          {status === "idle" && (
            <button
              type="button"
              onClick={startRecording}
              className="button primary"
              style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
            >
              <Mic size={16} />
              {uiLang === "en"
                ? "Start recording"
                : "Commencer l'enregistrement"}
            </button>
          )}

          {status === "recording" && (
            <>
              <button
                type="button"
                onClick={pauseRecording}
                className="button ghost"
                style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
              >
                <Pause size={15} />
                {uiLang === "en" ? "Pause" : "Pause"}
              </button>
              <button
                type="button"
                onClick={stopRecording}
                className="button danger"
                style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
              >
                <Square size={15} />
                {uiLang === "en" ? "Stop & Transcribe" : "Terminer & Analyser"}
              </button>
            </>
          )}

          {status === "paused" && (
            <>
              <button
                type="button"
                onClick={resumeRecording}
                className="button primary"
                style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
              >
                <Play size={15} />
                {uiLang === "en" ? "Resume" : "Reprendre"}
              </button>
              <button
                type="button"
                onClick={stopRecording}
                className="button danger"
                style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
              >
                <Square size={15} />
                {uiLang === "en" ? "Stop & Transcribe" : "Terminer & Analyser"}
              </button>
            </>
          )}

          {status === "transcribing" && (
            <button
              type="button"
              onClick={handleCancelAnalysis}
              className="button danger"
              style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
            >
              <XCircle size={15} />
              {uiLang === "en" ? "Stop Analysis" : "Arrêter l'analyse"}
            </button>
          )}
        </div>

        <div className="small muted">
          {uiLang === "en" ? "Model: " : "Reconnaissance : "}
          <b>
            {AVAILABLE_ASR_MODELS.find((m) => m.id === asrSettings.model)
              ?.name || asrSettings.engine}
          </b>
          <span style={{ opacity: 0.75, marginLeft: 4 }}>
            ({asrSettings.locale})
          </span>
        </div>
      </div>

      {errorMsg && (
        <div
          style={{
            padding: "0.75rem 1rem",
            borderRadius: 6,
            background: "#fee2e2",
            border: "1px solid #fca5a5",
            color: "#991b1b",
            fontSize: "0.85rem",
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Collapsible Activity & Diagnostic Logs Drawer */}
      <div style={{ marginTop: "0.25rem" }}>
        <div
          className="row between align-center"
          style={{ fontSize: "0.8rem" }}
        >
          <button
            type="button"
            onClick={() => setShowLogs((prev) => !prev)}
            style={{
              background: "transparent",
              border: 0,
              padding: "4px 6px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: showLogs
                ? "var(--accent, #6366f1)"
                : "var(--muted, #64748b)",
              fontWeight: 600,
              fontSize: "0.78rem",
              borderRadius: 4,
            }}
          >
            <Terminal size={14} />
            <span>
              {uiLang === "en"
                ? "Activity & Diagnostic Logs"
                : "Journaux d'activité & Diagnostics"}
            </span>
            <span
              style={{
                fontSize: "0.7rem",
                padding: "1px 6px",
                borderRadius: 10,
                background:
                  logs.length > 0
                    ? "rgba(99, 102, 241, 0.12)"
                    : "var(--surface-sunken, #f1f5f9)",
                color:
                  logs.length > 0 ? "var(--accent, #6366f1)" : "var(--muted)",
                fontFamily: "monospace",
              }}
            >
              {logs.length}
            </span>
            {showLogs ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {showLogs && logs.length > 0 && (
            <button
              type="button"
              onClick={() => setLogs([])}
              style={{
                background: "transparent",
                border: 0,
                color: "var(--muted, #94a3b8)",
                fontSize: "0.75rem",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <Trash2 size={12} />
              {uiLang === "en" ? "Clear" : "Effacer"}
            </button>
          )}
        </div>

        {showLogs && (
          <div
            style={{
              marginTop: "0.5rem",
              borderRadius: 6,
              background: "#090d16",
              border: "1px solid #1e293b",
              padding: "0.75rem",
              color: "#e2e8f0",
              fontFamily:
                "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              fontSize: "0.74rem",
              maxHeight: 180,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            {logs.length === 0 ? (
              <span style={{ color: "#64748b", fontStyle: "italic" }}>
                {uiLang === "en"
                  ? "No activity recorded yet. Start speaking or transcribing to view live diagnostics."
                  : "Aucune activité enregistrée. Parlez ou transcrivez pour voir les diagnostics en direct."}
              </span>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 6,
                    lineHeight: 1.45,
                    wordBreak: "break-word",
                  }}
                >
                  <span
                    style={{
                      color: "#64748b",
                      flexShrink: 0,
                      fontSize: "0.72rem",
                    }}
                  >
                    [{log.time}]
                  </span>
                  <span
                    style={{
                      flexShrink: 0,
                      color:
                        log.type === "success"
                          ? "#b8b8b8"
                          : log.type === "warn"
                            ? "#facc15"
                            : log.type === "error"
                              ? "#f87171"
                              : "#38bdf8",
                    }}
                  >
                    {log.type === "success"
                      ? "✓"
                      : log.type === "warn"
                        ? "▲"
                        : log.type === "error"
                          ? "✖"
                          : "●"}
                  </span>
                  <span
                    style={{
                      color:
                        log.type === "error"
                          ? "#fca5a5"
                          : log.type === "warn"
                            ? "#fef08a"
                            : log.type === "success"
                              ? "#e7e7e7"
                              : "#cbd5e1",
                    }}
                  >
                    {log.message}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (!compact) return expandedRecorder;

  return (
    <>
      <div
        className="compact-voice-recorder compact-voice-trigger"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 5,
          minHeight: 46,
        }}
      >
        {status === "recording" ? (
          <span
            className="speaking-recording-mic"
            aria-label={
              uiLang === "en" ? "Recording" : "Enregistrement en cours"
            }
          >
            <Mic size={16} />
          </span>
        ) : status === "transcribing" ? (
          <span
            className="button ghost small"
            aria-label="Transcription en cours"
          >
            <Loader2 size={16} className="spin accent" />
          </span>
        ) : (
          <button
            type="button"
            onClick={status === "paused" ? resumeRecording : startRecording}
            className="button primary small app-tooltip-trigger"
            aria-label={
              status === "paused"
                ? "Reprendre l’enregistrement"
                : "Parler au micro"
            }
            data-tooltip={
              status === "paused"
                ? "Reprendre l’enregistrement"
                : "Parler au micro"
            }
          >
            <Mic size={16} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setDetailsOpen(false)}
          className="button ghost small app-tooltip-trigger"
          aria-expanded={isExpanded}
          aria-label="Réduire les commandes vocales"
          data-tooltip="Réduire les commandes vocales"
        >
          <ChevronUp size={16} />
        </button>
      </div>
      {expandedRecorder}
    </>
  );
}
