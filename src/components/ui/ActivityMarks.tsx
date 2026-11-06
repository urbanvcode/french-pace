import type { CSSProperties } from "react";
import { CorrectIcon, iconSize, PauseIcon, WarningIcon } from "./icons";
import s from "./ActivityMarks.module.css";

export type JobMarkState = "queued" | "running" | "paused" | "done" | "failed";

/**
 * What a job is doing, as one small round mark. A running job shows how far it is by steps and
 * breathes slowly; a finished one settles once as a neutral check, as green means a right answer.
 * It only decorates: the words beside it say the same thing.
 */
export function JobMark({
  state,
  progress = 0,
  size = "md",
}: {
  state: JobMarkState;
  /** From 0 to 1: the steps done, for a running job. */
  progress?: number;
  size?: "sm" | "md";
}) {
  const icon = iconSize.xs;
  return (
    <span className={`${s.mark} ${s[size]} ${s[state]}`} data-job-mark={state} aria-hidden="true">
      {(state === "queued" || state === "running") && (
        <svg viewBox="0 0 20 20" className={s.ring}>
          <circle cx="10" cy="10" r="8" className={s.track} pathLength={1} />
          {state === "running" && (
            <circle
              cx="10"
              cy="10"
              r="8"
              className={`${s.arc} motion-breathe`}
              pathLength={1}
              strokeDasharray={`${progress} 1`}
            />
          )}
        </svg>
      )}
      {state === "paused" && <PauseIcon size={icon} />}
      {state === "done" && <CorrectIcon size={icon} className="motion-mark" />}
      {state === "failed" && <WarningIcon size={icon} />}
    </span>
  );
}

/**
 * Sound is playing: four slow bars, or still ones when paused. Under reduced motion they rest
 * at their full height, and the words beside them say whether it is playing.
 */
export function SoundLevels({ playing }: { playing: boolean }) {
  return (
    <span className={s.levels} data-sound-levels={playing ? "playing" : "paused"} aria-hidden="true">
      {[0, 1, 2, 3].map((bar) => (
        <span
          key={bar}
          className={`${s.bar} ${playing ? "motion-level" : ""}`}
          style={{ "--motion-phase": `${[-200, -1100, -600, -1500][bar]}ms` } as CSSProperties}
        />
      ))}
    </span>
  );
}
