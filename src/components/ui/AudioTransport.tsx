// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, ReactNode } from "react";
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

/** A fixed waveform's bar heights (shares of the track's height), the same on every render. */
const WAVE = Array.from({ length: 56 }, (_, index) =>
  (0.3 + Math.abs(Math.sin(index * 1.7) * Math.cos(index * 0.4)) * 0.7).toFixed(2),
);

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
  pauseLabel = "Pause",
  playIcon,
  layout = "row",
  wave = false,
  before,
  after,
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
  /** Its name while playing, when « Pause » alone isn't enough on the page. */
  pauseLabel?: string;
  /** Its icon while paused, when it does something else, such as preparing the audio again. */
  playIcon?: ReactNode;
  /**
   * "row": play, steps and the bar on one line. "centred": the bar across the top, the buttons
   * centred under it with the play button in the middle, as the activity player has it.
   */
  layout?: "row" | "centred";
  /** Draw the bar as a waveform that fills as it plays (still a slider underneath). */
  wave?: boolean;
  /** Controls around the steps: left and right of them when centred, after the bar in a row. */
  before?: ReactNode;
  after?: ReactNode;
  className?: string;
  /** Extra controls at the row's end, such as speed. */
  children?: ReactNode;
}) {
  const known = duration > 0;
  const at = Math.min(time, known ? duration : time);
  const share = known ? (at / duration) * 100 : 0;
  const playButton = (
    <ControlButton
      variant="icon"
      size="row"
      className={s.play}
      tooltip={playing ? pauseLabel : playLabel}
      aria-pressed={playing}
      disabled={disabled || preparing}
      onClick={onToggle}
    >
      {preparing ? (
        <LoadingIcon className="spin" size={iconSize.lg} />
      ) : !playing && playIcon ? (
        playIcon
      ) : playing ? (
        <PauseIcon size={iconSize.lg} fill="currentColor" />
      ) : (
        <PlayIcon size={iconSize.lg} fill="currentColor" className={s.playGlyph} />
      )}
    </ControlButton>
  );
  // In the row's capsule a step takes the capsule's size; centred, it stands at the row height.
  const stepButton = (direction: -1 | 1) => (
    <ControlButton
      variant="icon"
      size={layout === "centred" ? "row" : "default"}
      tooltip={direction < 0 ? `Reculer de ${step} secondes` : `Avancer de ${step} secondes`}
      disabled={disabled || !known}
      onClick={() => onSeek(Math.max(0, Math.min(duration, time + direction * step)))}
    >
      {direction < 0 ? <SeekBackIcon size={iconSize.md} /> : <SeekForwardIcon size={iconSize.md} />}
    </ControlButton>
  );
  const timeline = (
    <div className={s.timeline} data-wave={wave || undefined}>
      <span className={s.time}>{clockTime(at)}</span>
      <span className={s.track}>
        {wave && (
          <span className={s.wave} aria-hidden="true">
            {WAVE.map((height, index) => (
              <i
                key={index}
                data-done={(index + 0.5) / WAVE.length * 100 <= share || undefined}
                style={{ "--wave-h": height } as CSSProperties}
              />
            ))}
          </span>
        )}
        <Slider
          compact
          className={s.seek}
          label="Position d’écoute"
          min={0}
          max={known ? duration : 1}
          step={0.1}
          value={known ? at : 0}
          valueText={`${clockTime(at)} sur ${known ? clockTime(duration) : "–"}`}
          disabled={disabled || !known}
          onChange={onSeek}
        />
      </span>
      <span className={s.time}>{known ? clockTime(duration) : "–:––"}</span>
    </div>
  );
  const bars = (
    <span className={s.bars} data-on={playing || undefined}>
      {playing && <SoundBars />}
    </span>
  );
  if (layout === "centred")
    return (
      <div
        className={`${s.transport} ${s.centred} ${className}`}
        data-tint={skill}
        data-playing={playing || undefined}
      >
        {timeline}
        <div className={s.buttons}>
          {before}
          {step > 0 && stepButton(-1)}
          {playButton}
          {step > 0 && stepButton(1)}
          {after}
        </div>
        {children && <div className={s.extra}>{children}</div>}
      </div>
    );
  return (
    <div
      className={`${s.transport} ${className}`}
      data-tint={skill}
      data-playing={playing || undefined}
    >
      {playButton}
      {step > 0 && (
        <ControlGroup className={s.steps} aria-label="Se déplacer dans l’écoute">
          {stepButton(-1)}
          {stepButton(1)}
        </ControlGroup>
      )}
      {timeline}
      {bars}
      {(before || after) && (
        <div className={s.extra}>
          {before}
          {after}
        </div>
      )}
      {children && <div className={s.extra}>{children}</div>}
    </div>
  );
}
