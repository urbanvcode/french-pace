"use client";

import { useEffect, useState } from "react";
import {
  Square,
  Volume2,
  Mic,
  Loader2,
  Sparkles,
  X,
  Target,
  Pause,
  Play,
} from "lucide-react";
import {
  AUDIO_STATE_EVENT,
  RECORDING_STATE_EVENT,
  getAudioSettings,
  saveAudioSettings,
  subscribeAudioSettings,
  pauseFrenchAudio,
  resumeFrenchAudio,
  stopFrenchAudio,
  stopVoiceRecording,
  cancelVoiceAnalysis,
  AudioSettings,
} from "@/lib/audioSettings";

export default function GlobalAudioControl() {
  const [settings, setSettings] = useState<AudioSettings>(() =>
    getAudioSettings(),
  );

  // Playback state
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [playText, setPlayText] = useState("");
  const [ttsModelName, setTtsModelName] = useState<string | null>(null);
  const [ttsFallbackMessage, setTtsFallbackMessage] = useState<string | null>(null);

  // Recording & Analysis state
  const [recording, setRecording] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [asrModelName, setAsrModelName] = useState<string | null>(null);

  useEffect(() => {
    setSettings(getAudioSettings());
    const unsub = subscribeAudioSettings(setSettings);
    return () => unsub();
  }, []);

  useEffect(() => {
    const handleAudioState = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          playing: boolean;
          paused?: boolean;
          text?: string;
          engine?: string;
          modelName?: string;
          fallbackMessage?: string;
        }>
      ).detail;
      setPlaying(!!detail?.playing);
      setPaused(!!detail?.paused);
      if (detail?.text) setPlayText(detail.text);
      if (detail?.modelName) setTtsModelName(detail.modelName);
      setTtsFallbackMessage(detail?.fallbackMessage || null);
    };

    const handleRecordingState = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          recording?: boolean;
          analyzing?: boolean;
          modelName?: string;
          engine?: string;
        }>
      ).detail;
      setRecording(!!detail?.recording);
      setAnalyzing(!!detail?.analyzing);
      if (detail?.modelName) setAsrModelName(detail.modelName);
    };

    window.addEventListener(AUDIO_STATE_EVENT, handleAudioState);
    window.addEventListener(RECORDING_STATE_EVENT, handleRecordingState);

    return () => {
      window.removeEventListener(AUDIO_STATE_EVENT, handleAudioState);
      window.removeEventListener(RECORDING_STATE_EVENT, handleRecordingState);
    };
  }, []);

  // If user disabled floating status in settings, don't show
  if (settings.showFloatingStatus === false) {
    return null;
  }

  // If neither playing, recording, nor analyzing, don't show
  if (!playing && !paused && !recording && !analyzing) {
    return null;
  }

  // Mode 1: Recording Mode Active
  if (recording) {
    return (
      <aside
        className="global-audio-pill global-audio-recording"
        role="status"
        aria-live="polite"
        aria-label="Enregistrement vocal en cours"
      >
        <div className="global-audio-pulse-dot" />
        <div className="global-audio-info">
          <div className="global-audio-title-row">
            <Mic size={14} className="global-audio-icon" />
            <span className="global-audio-title">Écoute vocale active</span>
            {settings.showModelBadge !== false && asrModelName && (
              <span className="global-audio-badge asr-badge">
                {asrModelName}
              </span>
            )}
          </div>
          <small className="global-audio-subtitle">
            Microphone actif • Cliquez pour terminer
          </small>
        </div>
        <button
          type="button"
          onClick={stopVoiceRecording}
          className="global-audio-action-btn"
          title="Arrêter l'enregistrement vocal"
        >
          <Square size={12} fill="currentColor" />
          <span>Terminer</span>
        </button>
      </aside>
    );
  }

  // Mode 2: Voice Analysis / Transcription Active
  if (analyzing) {
    return (
      <aside
        className="global-audio-pill global-audio-analyzing"
        role="status"
        aria-live="polite"
        aria-label="Analyse vocale en cours"
      >
        <Loader2
          size={14}
          className="spin"
          style={{ color: "#a5b4fc", flexShrink: 0 }}
        />
        <div className="global-audio-info">
          <div className="global-audio-title-row">
            <Sparkles
              size={14}
              className="global-audio-icon"
              style={{ color: "#a5b4fc" }}
            />
            <span className="global-audio-title">Analyse vocale en cours</span>
            {settings.showModelBadge !== false && asrModelName && (
              <span className="global-audio-badge analyzing-badge">
                {asrModelName}
              </span>
            )}
          </div>
          <small className="global-audio-subtitle">
            Inférence IA (RTX 5090) • Cliquez pour annuler
          </small>
        </div>
        <button
          type="button"
          onClick={cancelVoiceAnalysis}
          className="global-audio-action-btn"
          title="Annuler l'analyse vocale"
          style={{
            background: "rgba(239, 68, 68, 0.25)",
            borderColor: "rgba(239, 68, 68, 0.45)",
            color: "#fca5a5",
          }}
        >
          <X size={12} />
          <span>Annuler</span>
        </button>
      </aside>
    );
  }

  // Mode 3: Playback Mode Active
  return (
    <aside
      className="global-audio-pill global-audio-playing"
      role="status"
      aria-live="polite"
      aria-label={paused ? "Lecture audio en pause" : "Lecture audio en cours"}
    >
      <div className={`global-audio-wave-anim${paused ? " paused" : ""}`}>
        <span />
        <span />
        <span />
      </div>
      <div className="global-audio-info">
        <div className="global-audio-title-row">
          <Volume2 size={14} className="global-audio-icon" />
          <span className="global-audio-title">Synthèse vocale</span>
          {(settings.showModelBadge !== false || ttsFallbackMessage) && ttsModelName && (
            <span className="global-audio-badge tts-badge">{ttsModelName}</span>
          )}
        </div>
        {playText && (
          <small className="global-audio-snippet" title={playText}>
            {playText.length > 50 ? `${playText.slice(0, 50)}...` : playText}
          </small>
        )}
        {ttsFallbackMessage && (
          <small className="global-audio-fallback-message" aria-live="polite">
            {ttsFallbackMessage}
          </small>
        )}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <button
          type="button"
          onClick={paused ? resumeFrenchAudio : pauseFrenchAudio}
          className="global-audio-action-btn app-tooltip-trigger"
          data-tooltip={paused ? "Reprendre la lecture" : "Mettre en pause"}
          aria-label={
            paused
              ? "Reprendre la lecture audio"
              : "Mettre en pause la lecture audio"
          }
        >
          {paused ? (
            <Play size={13} fill="currentColor" />
          ) : (
            <Pause size={13} fill="currentColor" />
          )}
        </button>
        <button
          type="button"
          onClick={() =>
            saveAudioSettings({
              karaokeEnabled: settings.karaokeEnabled === false,
            })
          }
          className="global-audio-action-btn app-tooltip-trigger"
          data-tooltip={
            settings.karaokeEnabled !== false
              ? "Désactiver le karaoké"
              : "Activer le karaoké"
          }
          style={{
            background:
              settings.karaokeEnabled !== false
                ? "rgba(37, 99, 235, 0.25)"
                : "transparent",
            borderColor:
              settings.karaokeEnabled !== false
                ? "rgba(96, 165, 250, 0.45)"
                : "rgba(255, 255, 255, 0.2)",
            color: settings.karaokeEnabled !== false ? "#93c5fd" : "#94a3b8",
          }}
          aria-label={
            settings.karaokeEnabled !== false
              ? "Désactiver le karaoké"
              : "Activer le karaoké"
          }
        >
          <Target size={12} />
          <span>Karaoké</span>
        </button>
        <button
          type="button"
          onClick={stopFrenchAudio}
          className="global-audio-action-btn app-tooltip-trigger"
          data-tooltip="Arrêter toute lecture audio"
          aria-label="Arrêter toute lecture audio"
        >
          <Square size={12} fill="currentColor" />
          <span>Arrêter</span>
        </button>
      </div>
    </aside>
  );
}
