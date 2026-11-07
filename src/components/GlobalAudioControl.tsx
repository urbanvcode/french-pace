"use client";

import { useEffect, useState } from "react";
import {
  Target,
} from "lucide-react";
import { AiIcon, CloseIcon, ListenIcon, PauseIcon, PlayIcon, RecordIcon, StopIcon } from "@/components/ui/icons";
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

import VoiceOrb from "./VoiceOrb";
import FloatingLayer from "@/components/ui/FloatingLayer";
import TooltipButton from "@/components/ui/TooltipButton";
import styles from "./GlobalAudioControl.module.css";

export default function GlobalAudioControl() {
  return (
    <FloatingLayer>
      <AudioPill />
    </FloatingLayer>
  );
}

function AudioPill() {
  const [settings, setSettings] = useState<AudioSettings>(() =>
    getAudioSettings(),
  );

  // Playback state
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [playText, setPlayText] = useState("");
  const [ttsModelName, setTtsModelName] = useState<string | null>(null);
  const [ttsFallbackMessage, setTtsFallbackMessage] = useState<string | null>(
    null,
  );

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
        data-floating-piece
        className={`global-audio-pill material-frost ${styles.player} ${styles.recording}`}
        role="status"
        aria-live="polite"
        aria-label="Enregistrement vocal en cours"
      >
        <VoiceOrb />
        <div className="global-audio-info">
          <div className="global-audio-title-row">
            <RecordIcon size={14} className="global-audio-icon" />
            <span className="global-audio-title">Écoute vocale active</span>
            {settings.showModelBadge !== false && asrModelName && (
              <span className="global-audio-badge asr-badge">
                {asrModelName}
              </span>
            )}
          </div>
          <small className="global-audio-subtitle">Je vous écoute…</small>
        </div>
        <TooltipButton
          onClick={stopVoiceRecording}
          className="global-audio-action-btn"
          tooltip="Arrêter l'enregistrement vocal"
        >
          <StopIcon size={12} fill="currentColor" />
          <span>Terminer</span>
        </TooltipButton>
      </aside>
    );
  }

  // Mode 2: Voice Analysis / Transcription Active
  if (analyzing) {
    return (
      <aside
        data-floating-piece
        className={`global-audio-pill material-frost ${styles.player}`}
        role="status"
        aria-live="polite"
        aria-label="Analyse vocale en cours"
      >
        <VoiceOrb />
        <div className="global-audio-info">
          <div className="global-audio-title-row">
            <AiIcon size={14} className="global-audio-icon" />
            <span className="global-audio-title">Analyse vocale en cours</span>
            {settings.showModelBadge !== false && asrModelName && (
              <span className="global-audio-badge analyzing-badge">
                {asrModelName}
              </span>
            )}
          </div>
          <small className="global-audio-subtitle">
            Transcription de votre voix…
          </small>
        </div>
        <TooltipButton
          onClick={cancelVoiceAnalysis}
          className="global-audio-action-btn"
          tooltip="Annuler l'analyse vocale"
        >
          <CloseIcon size={12} />
          <span>Annuler</span>
        </TooltipButton>
      </aside>
    );
  }

  // Mode 3: Playback Mode Active
  return (
    <aside
        data-floating-piece
      className={`global-audio-pill material-frost ${styles.player}`}
      role="status"
      aria-live="polite"
      aria-label={paused ? "Lecture audio en pause" : "Lecture audio en cours"}
    >
      <VoiceOrb paused={paused} />
      <div className="global-audio-info">
        <div className="global-audio-title-row">
          <ListenIcon size={14} className="global-audio-icon" />
          <span className="global-audio-title">
            {paused ? "Lecture en pause" : "Lecture à voix haute"}
          </span>
          {(settings.showModelBadge !== false || ttsFallbackMessage) &&
            ttsModelName && (
              <span className="global-audio-badge tts-badge">
                {ttsModelName}
              </span>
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
      <div className={styles.controls}>
        <TooltipButton
          onClick={paused ? resumeFrenchAudio : pauseFrenchAudio}
          className="global-audio-action-btn"
          tooltip={paused ? "Reprendre la lecture" : "Mettre en pause"}
          aria-label={
            paused
              ? "Reprendre la lecture audio"
              : "Mettre en pause la lecture audio"
          }
        >
          {paused ? (
            <PlayIcon size={13} fill="currentColor" />
          ) : (
            <PauseIcon size={13} fill="currentColor" />
          )}
        </TooltipButton>
        <TooltipButton
          onClick={() =>
            saveAudioSettings({
              karaokeEnabled: settings.karaokeEnabled === false,
            })
          }
          className="global-audio-action-btn"
          tooltip={
            settings.karaokeEnabled !== false
              ? "Désactiver le karaoké"
              : "Activer le karaoké"
          }
          aria-pressed={settings.karaokeEnabled !== false}
          aria-label={
            settings.karaokeEnabled !== false
              ? "Désactiver le karaoké"
              : "Activer le karaoké"
          }
        >
          <Target size={12} />
          <span>Karaoké</span>
        </TooltipButton>
        <TooltipButton
          onClick={stopFrenchAudio}
          className="global-audio-action-btn"
          tooltip="Arrêter toute lecture audio"
          aria-label="Arrêter toute lecture audio"
        >
          <StopIcon size={12} fill="currentColor" />
          <span>Arrêter</span>
        </TooltipButton>
      </div>
    </aside>
  );
}
