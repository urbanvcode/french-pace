"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { SoundLevels } from "@/components/ui/ActivityMarks";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  AiIcon,
  CloseIcon,
  KaraokeIcon,
  ListenIcon,
  PlayIcon,
  RecordIcon,
  SoundPauseIcon,
  SoundStopIcon,
} from "@/components/ui/icons";
import { ShelfPiece, useShelf } from "@/components/shelf/ShelfProvider";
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

import { motionMs } from "@/lib/motion";
import VoiceOrb from "./VoiceOrb";
import styles from "./GlobalAudioControl.module.css";

type Mode = "recording" | "analyzing" | "playback";

/**
 * On the shelf: a card with its words at the foot of the menu, or a round mark that opens the same
 * card as a panel. Recording and voice analysis always show theirs, as they need an answer.
 */
function Player({
  mark,
  label,
  mustShow,
  name,
  closing,
  children,
}: {
  mark: ReactNode;
  label: string;
  mustShow: boolean;
  name: string;
  closing: boolean;
  children: ReactNode;
}) {
  const { form } = useShelf();
  const [open, setOpen] = useState(false);
  const shown = form === "wide" || open || mustShow;
  // One panel at a time in this spot (U.9).
  useEffect(() => {
    const closed = () => setOpen(false);
    window.addEventListener("frenchprep:shelf-panel-opened", closed);
    return () => window.removeEventListener("frenchprep:shelf-panel-opened", closed);
  }, []);
  return (
    <ShelfPiece slot="sound">
      <aside
        className={`global-audio-pill ${styles.player} ${closing ? "motion-exit" : "motion-enter"}`}
        data-closing={closing || undefined}
        role="status"
        aria-live="polite"
        aria-label={label}
        data-floating-piece
        data-form={form}
      >
        {form === "icons" && (
          <ControlButton
            variant="icon"
            tooltip={name}
            aria-expanded={shown}
            className={styles.toggle}
            onClick={() => setOpen(!open)}
            data-sound-entry
          >
            {mark}
          </ControlButton>
        )}
        {shown && (
          <div
            className={`${form === "wide" ? "material-surface" : `${styles.panel} material-frost motion-enter`} ${styles.card}`}
            data-floating-piece
          >
            {form === "wide" ? mark : null}
            {children}
          </div>
        )}
      </aside>
    </ShelfPiece>
  );
}

export default function GlobalAudioControl() {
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

  // What shows. It stays for its exit, as it was, then goes.
  const active = playing || paused || recording || analyzing;
  const current: Mode | null = recording ? "recording" : analyzing ? "analyzing" : active ? "playback" : null;
  const [mode, setMode] = useState<Mode | null>(null);
  const leavingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (leavingTimer.current) clearTimeout(leavingTimer.current);
    if (current) {
      setMode(current);
      return;
    }
    leavingTimer.current = setTimeout(() => setMode(null), motionMs("--motion-exit"));
    return () => {
      if (leavingTimer.current) clearTimeout(leavingTimer.current);
    };
  }, [current]);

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

  // Only while sound plays or the voice is in use: otherwise it isn't there at all, with no slot.
  if (!mode) return null;
  const leaving = !active;

  // Mode 1: Recording Mode Active
  if (mode === "recording") {
    return (
      <Player
        closing={leaving}
        mark={<VoiceOrb mode="listening" />}
        label="Enregistrement vocal en cours"
        name="Écoute vocale active"
        mustShow
      >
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
        <ControlButton
          size="row"
          icon={<SoundStopIcon size={12} fill="currentColor" />}
          tooltip="Arrêter l'enregistrement vocal"
          onClick={stopVoiceRecording}
          className={styles.action}
        >
          Terminer
        </ControlButton>
      </Player>
    );
  }

  // Mode 2: Voice Analysis / Transcription Active
  if (mode === "analyzing") {
    return (
      <Player
        closing={leaving}
        mark={<VoiceOrb />}
        label="Analyse vocale en cours"
        name="Analyse vocale en cours"
        mustShow
      >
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
        <ControlButton
          size="row"
          icon={<CloseIcon size={12} />}
          tooltip="Annuler l'analyse vocale"
          onClick={cancelVoiceAnalysis}
          className={styles.action}
        >
          Annuler
        </ControlButton>
      </Player>
    );
  }

  // Mode 3: Playback Mode Active
  const karaoke = settings.karaokeEnabled !== false;
  return (
    <Player
      closing={leaving}
      mark={<SoundLevels playing={!paused} />}
      label={paused ? "Lecture audio en pause" : "Lecture audio en cours"}
      name={paused ? "Lecture en pause" : "Lecture à voix haute"}
      mustShow={false}
    >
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
      <ControlGroup bare aria-label="Lecture" className={styles.controls}>
        <ControlButton
          variant="icon"
          tooltip={paused ? "Reprendre la lecture" : "Mettre en pause"}
          aria-label={
            paused ? "Reprendre la lecture audio" : "Mettre en pause la lecture audio"
          }
          onClick={paused ? resumeFrenchAudio : pauseFrenchAudio}
        >
          {paused ? <PlayIcon size={13} fill="currentColor" /> : <SoundPauseIcon size={13} fill="currentColor" />}
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip={karaoke ? "Désactiver le karaoké" : "Activer le karaoké"}
          aria-pressed={karaoke}
          onClick={() => saveAudioSettings({ karaokeEnabled: !karaoke })}
        >
          <KaraokeIcon size={13} />
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip="Arrêter toute lecture audio"
          onClick={stopFrenchAudio}
        >
          <SoundStopIcon size={12} fill="currentColor" />
        </ControlButton>
      </ControlGroup>
    </Player>
  );
}
