"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { SoundLevels } from "@/components/ui/ActivityMarks";
import Chip from "@/components/ui/Chip";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import Slider from "@/components/ui/Slider";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { useTooltip } from "@/components/ui/Tooltip";
import {
  AiIcon,
  BackIcon,
  CloseIcon,
  KaraokeIcon,
  RecordIcon,
  SeekBackIcon,
  SeekForwardIcon,
  SoundPauseIcon,
  SoundPlayIcon,
  SoundStopIcon,
  SpeedIcon,
  iconSize,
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
import {
  PLAYER_SPEEDS,
  SEEK_STEP_SECONDS,
  formatClock,
  formatSpeed,
  getNowPlaying,
  speedChoices,
  subscribeNowPlaying,
  wayBackFrom,
  type NowPlaying,
} from "@/lib/now-playing";

import { motionMs } from "@/lib/motion";
import VoiceOrb from "./VoiceOrb";
import styles from "./GlobalAudioControl.module.css";

type Mode = "recording" | "analyzing" | "playback";

const NO_SEEK_REASON = "Cette lecture ne permet pas de se déplacer.";
const NO_SPEED_REASON = "Cette lecture ne permet pas de changer la vitesse.";

/** Recording and voice analysis: the same card everywhere, as they need an answer. */
function VoicePlayer({
  mark,
  label,
  name,
  closing,
  children,
}: {
  mark: ReactNode;
  label: string;
  name: string;
  closing: boolean;
  children: ReactNode;
}) {
  const { form } = useShelf();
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
            aria-expanded
            className={styles.toggle}
            data-sound-entry
          >
            {mark}
          </ControlButton>
        )}
        <div
          className={`${form === "wide" ? "material-surface" : `${styles.floating} material-frost motion-enter`} ${styles.card}`}
          data-floating-piece
        >
          {form === "wide" ? mark : null}
          {children}
        </div>
      </aside>
    </ShelfPiece>
  );
}

/** The bar over the whole sound. It follows the sound until the learner takes the thumb. */
function SeekBar({ view, times = false }: { view: NowPlaying; times?: boolean }) {
  const [held, setHeld] = useState<number | null>(null);
  const { trigger, describedBy, handlers, node } = useTooltip(view.seekBlocked ?? "");
  const shown = held ?? view.position;
  const total = view.duration > 0 ? view.duration : 1;
  const place = `${formatClock(shown)} sur ${view.estimated ? "environ " : ""}${formatClock(Math.ceil(view.duration))}`;
  const reason = view.seekBlocked
    ? { ...handlers, "aria-describedby": describedBy }
    : {};
  return (
    <div
      ref={trigger as RefObject<HTMLDivElement>}
      className={styles.seek}
      data-seek-blocked={view.seekBlocked ? "" : undefined}
      onPointerCancel={() => setHeld(null)}
      onBlur={() => setHeld(null)}
      {...reason}
    >
      <Slider
        compact
        label="Position dans la lecture"
        valueLabel={place}
        value={Math.min(shown, total)}
        min={0}
        max={total}
        step={0.1}
        disabled={!!view.seekBlocked}
        onChange={setHeld}
        onCommit={(next) => {
          setHeld(null);
          view.seek(next);
        }}
      />
      {times && (
        <span className={styles.times}>
          <span data-seek-now>{formatClock(shown)}</span>
          <span data-seek-total>
            {view.estimated ? "≈ " : ""}
            {formatClock(Math.ceil(view.duration))}
          </span>
        </span>
      )}
      {view.seekBlocked && node}
    </div>
  );
}

/** What the player does: everything the card leaves out, with what can't be done and why. */
function PlaybackPanel({
  view,
  showModel,
  karaoke,
  onClose,
  children,
}: {
  view: NowPlaying;
  showModel: boolean;
  karaoke: boolean;
  onClose: () => void;
  children?: ReactNode;
}) {
  const pathname = usePathname();
  const back = wayBackFrom(view.href, pathname);
  const paused = view.status === "paused";
  const seekOff = !!view.seekBlocked;
  const speedOff = !!view.speedBlocked;
  const reasons = [...new Set([view.seekBlocked, view.speedBlocked].filter(Boolean))];
  return (
    <>
      <header className={styles.panelHead}>
        <span className={styles.panelStatus}>
          {children}
          {view.status === "loading" ? "Chargement…" : paused ? "Lecture en pause" : "Lecture en cours"}
        </span>
        {/* Up here so stop stays in view when the panel scrolls, as it does above a popup. */}
        <ControlGroup aria-label="Lecture">
          <ControlButton
            variant="icon"
            tooltip={karaoke ? "Désactiver le karaoké" : "Activer le karaoké"}
            aria-pressed={karaoke}
            onClick={() => saveAudioSettings({ karaokeEnabled: !karaoke })}
          >
            <KaraokeIcon size={iconSize.sm} />
          </ControlButton>
          <ControlButton
            variant="icon"
            tooltip="Arrêter toute lecture audio"
            onClick={view.stop}
          >
            <SoundStopIcon size={iconSize.xs} fill="currentColor" />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Réduire" onClick={onClose}>
            <CloseIcon size={iconSize.sm} />
          </ControlButton>
        </ControlGroup>
      </header>
      <div className={styles.what} aria-live="off">
        <p className={styles.title} data-sound-title>
          {view.title}
        </p>
        {showModel && view.modelName && (
          <p className={styles.model}>{view.modelName}</p>
        )}
        {view.sentence && (
          <p className={styles.sentence} lang="fr" data-sentence>
            {view.sentence}
          </p>
        )}
        {view.fallbackMessage && (
          <p className={styles.model} aria-live="polite">
            {view.fallbackMessage}
          </p>
        )}
      </div>
      <SeekBar view={view} times />
      <div className={styles.transport}>
        <ControlButton
          variant="icon"
          size="row"
          tooltip={view.seekBlocked ?? `Reculer de ${SEEK_STEP_SECONDS} secondes`}
          aria-label={`Reculer de ${SEEK_STEP_SECONDS} secondes`}
          aria-disabled={seekOff || undefined}
          className={seekOff ? styles.off : ""}
          onClick={() => !seekOff && view.seek(view.position - SEEK_STEP_SECONDS)}
        >
          <SeekBackIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton
          variant="icon"
          size="row"
          emphasis
          tooltip={paused ? "Reprendre la lecture" : "Mettre en pause"}
          aria-label={paused ? "Reprendre la lecture audio" : "Mettre en pause la lecture audio"}
          onClick={paused ? view.play : view.pause}
        >
          {paused ? (
            <SoundPlayIcon size={iconSize.md} fill="currentColor" />
          ) : (
            <SoundPauseIcon size={iconSize.md} fill="currentColor" />
          )}
        </ControlButton>
        <ControlButton
          variant="icon"
          size="row"
          tooltip={view.seekBlocked ?? `Avancer de ${SEEK_STEP_SECONDS} secondes`}
          aria-label={`Avancer de ${SEEK_STEP_SECONDS} secondes`}
          aria-disabled={seekOff || undefined}
          className={seekOff ? styles.off : ""}
          onClick={() => !seekOff && view.seek(view.position + SEEK_STEP_SECONDS)}
        >
          <SeekForwardIcon size={iconSize.md} />
        </ControlButton>
      </div>
      <div className={styles.speedRow} role="group" aria-label="Vitesse de lecture">
        <SpeedIcon size={iconSize.sm} className={styles.speedIcon} />
        {speedChoices(view.speeds, view.speed).map((rate) => (
          <Chip
            key={rate}
            selected={view.speed === rate}
            disabled={speedOff}
            onClick={() => view.setSpeed(rate)}
          >
            {formatSpeed(rate)}
          </Chip>
        ))}
      </div>
      {reasons.map((reason) => (
        <p key={reason} className={styles.reason} data-sound-reason>
          {reason}
        </p>
      ))}
      {back && (
        <ControlLink
          href={back}
          size="row"
          icon={<BackIcon size={iconSize.sm} />}
          className={styles.back}
          data-sound-back
        >
          Revenir à la page
        </ControlLink>
      )}
    </>
  );
}

/** Sound playing: a card with the title and the bar, or a round mark; either opens the whole panel. */
function PlaybackPlayer({
  view,
  showModel,
  karaoke,
  closing,
}: {
  view: NowPlaying;
  showModel: boolean;
  karaoke: boolean;
  closing: boolean;
}) {
  const { form } = useShelf();
  const [open, setOpen] = useState(false);
  // One panel at a time in this spot (U.9).
  useEffect(() => {
    const closed = () => setOpen(false);
    window.addEventListener("frenchprep:shelf-panel-opened", closed);
    return () => window.removeEventListener("frenchprep:shelf-panel-opened", closed);
  }, []);
  const paused = view.status === "paused";
  const name = view.title;
  const mark = <SoundLevels playing={view.status === "playing"} />;
  return (
    <ShelfPiece slot="sound">
      <aside
        className={`global-audio-pill ${styles.player} ${closing ? "motion-exit" : "motion-enter"}`}
        data-closing={closing || undefined}
        role="status"
        aria-live="polite"
        aria-label={paused ? "Lecture audio en pause" : "Lecture audio en cours"}
        data-floating-piece
        data-form={form}
      >
        {form === "icons" && (
          <ControlButton
            variant="icon"
            tooltip={name}
            aria-expanded={open}
            className={styles.toggle}
            onClick={() => setOpen(!open)}
            data-sound-entry
          >
            {mark}
          </ControlButton>
        )}
        {form === "wide" && (
          <div className={`material-surface ${styles.shelfCard}`} data-floating-piece aria-live="off">
            <div className={styles.cardHead}>
              <SurfaceButton
                className={styles.entry}
                aria-expanded={open}
                aria-label={`Lecture : ${name}`}
                onClick={() => setOpen(!open)}
                data-sound-entry
              >
                {mark}
                <span className={styles.entryTitle} title={name}>
                  {name}
                </span>
              </SurfaceButton>
              <ControlGroup bare aria-label="Lecture" className={styles.controls}>
                <ControlButton
                  variant="icon"
                  tooltip={paused ? "Reprendre la lecture" : "Mettre en pause"}
                  aria-label={paused ? "Reprendre la lecture audio" : "Mettre en pause la lecture audio"}
                  onClick={paused ? view.play : view.pause}
                >
                  {paused ? (
                    <SoundPlayIcon size={iconSize.sm} fill="currentColor" />
                  ) : (
                    <SoundPauseIcon size={iconSize.sm} fill="currentColor" />
                  )}
                </ControlButton>
                <ControlButton
                  variant="icon"
                  tooltip="Arrêter toute lecture audio"
                  onClick={view.stop}
                >
                  <SoundStopIcon size={iconSize.xs} fill="currentColor" />
                </ControlButton>
              </ControlGroup>
            </div>
            <SeekBar view={view} />
          </div>
        )}
        {open && (
          <section
            className={`${styles.floating} material-frost motion-enter ${styles.panel}`}
            data-floating-piece
            data-panel="sound"
            aria-label="Lecture audio"
          >
            <PlaybackPanel
              view={view}
              showModel={showModel}
              karaoke={karaoke}
              onClose={() => setOpen(false)}
            >
              {mark}
            </PlaybackPanel>
          </section>
        )}
      </aside>
    </ShelfPiece>
  );
}

export default function GlobalAudioControl() {
  const [settings, setSettings] = useState<AudioSettings>(() =>
    getAudioSettings(),
  );
  const nowPlaying = useSyncExternalStore(subscribeNowPlaying, getNowPlaying, () => null);
  // Kept for its exit: the record is gone once the sound has stopped.
  const lastPlaying = useRef<NowPlaying | null>(null);
  if (nowPlaying) lastPlaying.current = nowPlaying;

  // Said by the shared voice's state event, for anyone not on the record.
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
  const active = !!nowPlaying || playing || paused || recording || analyzing;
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
      <VoicePlayer
        closing={leaving}
        mark={<VoiceOrb mode="listening" />}
        label="Enregistrement vocal en cours"
        name="Écoute vocale active"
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
      </VoicePlayer>
    );
  }

  // Mode 2: Voice Analysis / Transcription Active
  if (mode === "analyzing") {
    return (
      <VoicePlayer
        closing={leaving}
        mark={<VoiceOrb />}
        label="Analyse vocale en cours"
        name="Analyse vocale en cours"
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
      </VoicePlayer>
    );
  }

  // Mode 3: Playback Mode Active. A state event with no record has only its text and can't seek.
  const view: NowPlaying = nowPlaying ??
    ((!active && lastPlaying.current) || {
      status: paused ? "paused" : "playing",
      title: playText || "Lecture à voix haute",
      href: "",
      sentence: playText || null,
      position: 0,
      duration: 0,
      estimated: false,
      speed: settings.speed,
      speeds: PLAYER_SPEEDS,
      seekBlocked: NO_SEEK_REASON,
      speedBlocked: NO_SPEED_REASON,
      modelName: ttsModelName,
      fallbackMessage: ttsFallbackMessage,
      play: resumeFrenchAudio,
      pause: pauseFrenchAudio,
      stop: stopFrenchAudio,
      seek: () => {},
      setSpeed: () => {},
    });
  return (
    <PlaybackPlayer
      view={view}
      showModel={settings.showModelBadge !== false || !!view.fallbackMessage}
      karaoke={settings.karaokeEnabled !== false}
      closing={leaving}
    />
  );
}
