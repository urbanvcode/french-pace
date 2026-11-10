"use client";

import type { ReactNode } from "react";
import type { SkillId } from "@/lib/skill-appearance";
import ControlButton, { ControlGroup } from "./ControlButton";
import Slider from "./Slider";
import SoundBars from "./SoundBars";
import {
  LoadingIcon,
  PauseIcon,
  PlayIcon,
  SeekBackIcon,
  SeekForwardIcon,
  iconSize,
} from "./icons";
import s from "./AudioTransport.module.css";

/** "1:05" from seconds; hours only when there are some. */
export function clockTime(seconds: number) {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const sec = String(whole % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/**
 * The app's audio player face (12.3): a round play button in the competence's colour, a step back and
 * forward, and a seek bar between the two times, with the sound bars while it plays. It draws state
 * only: the page keeps its own (hidden) audio element, so how listening works doesn't change.
 */
export default function AudioTransport({
  playing,
  time,
  duration,
  onToggle,
  onSeek,
  skill,
  step = 5,
  disabled = false,
  preparing = false,
  playLabel = "Écouter",
  className = "",
  children,
}: {
  playing: boolean;
  /** Seconds. */
  time: number;
  /** Seconds; 0 while unknown. */
  duration: number;
  onToggle: () => void;
  onSeek: (seconds: number) => void;
  /** The competence whose colour the play button and the bar take; none keeps the neutral action. */
  skill?: SkillId;
  /** Seconds moved by the step buttons; 0 hides them. */
  step?: number;
  disabled?: boolean;
  /** The audio is being made or loaded: the play button turns. */
  preparing?: boolean;
  /** The play button's name while paused. */
  playLabel?: string;
  className?: string;
  /** Extra controls at the row's end, such as speed. */
  children?: ReactNode;
}) {
  const known = duration > 0;
  const at = Math.min(time, known ? duration : time);
  return (
    <div
      className={`${s.transport} ${className}`}
      data-tint={skill}
      data-playing={playing || undefined}
    >
      <ControlButton
        variant="icon"
        size="row"
        className={s.play}
        tooltip={playing ? "Pause" : playLabel}
        aria-pressed={playing}
        disabled={disabled || preparing}
        onClick={onToggle}
      >
        {preparing ? (
          <LoadingIcon className="spin" size={iconSize.lg} />
        ) : playing ? (
          <PauseIcon size={iconSize.lg} fill="currentColor" />
        ) : (
          <PlayIcon size={iconSize.lg} fill="currentColor" className={s.playGlyph} />
        )}
      </ControlButton>
      {step > 0 && (
        <ControlGroup className={s.steps} aria-label="Se déplacer dans l’écoute">
          <ControlButton
            variant="icon"
            size="row"
            tooltip={`Reculer de ${step} secondes`}
            disabled={disabled || !known}
            onClick={() => onSeek(Math.max(0, time - step))}
          >
            <SeekBackIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton
            variant="icon"
            size="row"
            tooltip={`Avancer de ${step} secondes`}
            disabled={disabled || !known}
            onClick={() => onSeek(Math.min(duration, time + step))}
          >
            <SeekForwardIcon size={iconSize.md} />
          </ControlButton>
        </ControlGroup>
      )}
      <div className={s.timeline}>
        <span className={s.time}>{clockTime(at)}</span>
        <Slider
          compact
          className={s.seek}
          label="Position d’écoute"
          min={0}
          max={known ? duration : 1}
          step={0.1}
          value={known ? at : 0}
          valueLabel={`${clockTime(at)} sur ${known ? clockTime(duration) : "–"}`}
          disabled={disabled || !known}
          onChange={onSeek}
        />
        <span className={s.time}>{known ? clockTime(duration) : "–:––"}</span>
      </div>
      <span className={s.bars} data-on={playing || undefined}>
        {playing && <SoundBars />}
      </span>
      {children && <div className={s.extra}>{children}</div>}
    </div>
  );
}
