"use client";

import { createContext, useContext, type CSSProperties } from "react";
import { CorrectIcon, iconSize, ListenIcon, PauseIcon, WarningIcon } from "./icons";
import LottieMark from "./LottieMark";
import s from "./ActivityMarks.module.css";

export type JobMarkState = "queued" | "running" | "paused" | "done" | "failed";

/**
 * Two looks for these marks, both kept until the user chooses (U.1, 2026-11-07). "drawn" is a ring
 * and four bars in CSS. "lottie" is the app's own Perles, Goutte and Onde (animations.ts).
 */
export type MarkLookName = "drawn" | "lottie";
export const MarkLook = createContext<MarkLookName>("drawn");

/**
 * What a job is doing, as one small round mark. A finished one rests as a neutral check, as green
 * means a right answer. It only decorates: the words beside it say the same thing.
 */
export function JobMark({
  state,
  progress = 0,
  size = "md",
  fresh = false,
  frame,
}: {
  state: JobMarkState;
  /** From 0 to 1: the steps done, for a running job. */
  progress?: number;
  size?: "sm" | "md";
  /** Only with Lottie: it has only just finished, so Goutte plays once. */
  fresh?: boolean;
  /** Only with Lottie: hold one frame of the animation, for a sample. */
  frame?: number;
}) {
  const lottie = useContext(MarkLook) === "lottie";
  const icon = iconSize.xs;
  const check = <CorrectIcon size={icon} className="motion-mark" />;
  const ring = (breathing: boolean) => (
    <svg viewBox="0 0 20 20" className={s.ring}>
      <circle cx="10" cy="10" r="8" className={s.track} pathLength={1} />
      <circle
        cx="10"
        cy="10"
        r="8"
        className={`${s.arc} ${breathing ? "motion-breathe" : ""}`}
        pathLength={1}
        strokeDasharray={`${progress} 1`}
      />
    </svg>
  );
  const playsGoutte = lottie && fresh && state === "done";
  return (
    <span
      className={`${s.mark} ${s[lottie ? "lg" : size]} ${s[state]} ${playsGoutte ? s.fresh : ""}`}
      data-job-mark={state}
      aria-hidden="true"
    >
      {state === "queued" && (
        <svg viewBox="0 0 20 20" className={s.ring}>
          <circle cx="10" cy="10" r="8" className={s.track} pathLength={1} />
        </svg>
      )}
      {state === "running" &&
        (lottie ? (
          <LottieMark name="queue" className={s.art} frame={frame} fallback={ring(false)} />
        ) : (
          ring(true)
        ))}
      {state === "paused" && <PauseIcon size={icon} />}
      {state === "done" &&
        (playsGoutte ? (
          <LottieMark name="ready" className={s.art} frame={frame} fallback={check} />
        ) : (
          check
        ))}
      {state === "failed" && <WarningIcon size={icon} />}
    </span>
  );
}

/**
 * Sound is playing. Drawn: four slow bars, lying down when paused and still under reduced motion.
 * Lottie: Onde, the same wave as VoiceOrb, resting on its still frame when paused or reduced.
 * The words beside it say whether it is playing.
 */
export function SoundLevels({ playing, frame }: { playing: boolean; frame?: number }) {
  const lottie = useContext(MarkLook) === "lottie";
  if (lottie)
    return (
      <span className={s.wave} data-sound-levels={playing ? "playing" : "paused"} aria-hidden="true">
        <LottieMark
          name="voice"
          active={playing}
          frame={frame}
          className={s.art}
          fallback={<ListenIcon size={iconSize.md} />}
        />
      </span>
    );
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
