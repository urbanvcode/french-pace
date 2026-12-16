// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useContext, useId, type CSSProperties } from "react";
import { iconSize, ListenIcon, PauseIcon, WarningIcon } from "./icons";
import { MarkLook } from "./mark-look-context";
import LottieMark from "./LottieMark";
import TickBloom from "./TickBloom";
import s from "./ActivityMarks.module.css";

export type JobMarkState = "queued" | "running" | "paused" | "done" | "failed";

export { MarkLook };

/**
 * What a job is doing, as one small round mark. A finished one rests as a light glass circle with a
 * tick in the flag colours (no green: green means a right answer), and when it has only just
 * finished (`fresh`) TickBloom plays once, or Goutte in the colourful set. It only decorates: the
 * words beside it say the same thing.
 */
/** The shortest arc a running ring shows, as a share of the circle. */
const RUNNING_ARC = 0.25;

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
  /** It has only just finished: TickBloom plays once (Goutte in the colourful set). */
  fresh?: boolean;
  /** Only with Lottie: hold one frame of the animation, for a sample. */
  frame?: number;
}) {
  const lottie = useContext(MarkLook) === "lottie";
  const icon = iconSize.xs;
  const tint = useId();
  // The finished tick in the flag colours, drawn as the shared check's path with a gradient stroke.
  const check = (
    <svg viewBox="0 0 24 24" width={icon} height={icon} className={`${s.flagTick} motion-mark`}>
      <defs>
        <linearGradient id={tint} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" className={s.flagA} />
          <stop offset="1" className={s.flagB} />
        </linearGradient>
      </defs>
      <path d="M20 6 9 17l-5-5" stroke={`url(#${tint})`} />
    </svg>
  );
  // Running, the ring turns (still under reduced motion), with at least a short arc so it reads as
  // working before the first step is done.
  const ring = (turning: boolean) => (
    <span className={`${s.spin} ${turning ? "motion-turn" : ""}`}>
      <svg viewBox="0 0 20 20" className={s.ring}>
        <circle cx="10" cy="10" r="8" className={s.track} pathLength={1} />
        <circle
          cx="10"
          cy="10"
          r="8"
          className={s.arc}
          pathLength={1}
          strokeDasharray={`${turning ? Math.max(progress, RUNNING_ARC) : progress} 1`}
        />
      </svg>
    </span>
  );
  const playsGoutte = lottie && fresh && state === "done";
  const playsPerles = lottie && state === "running";
  return (
    <span
      className={`${s.mark} ${s[lottie ? "lg" : size]} ${s[state]} ${playsGoutte ? s.fresh : ""} ${playsPerles ? s.perles : ""}`}
      data-job-mark={state}
      data-look={lottie ? "lottie" : "drawn"}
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
      {state === "done" && !lottie && <TickBloom trigger={fresh ? 1 : 0} />}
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
      <span
        className={s.wave}
        data-sound-levels={playing ? "playing" : "paused"}
        data-look="lottie"
        aria-hidden="true"
      >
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
    <span
      className={s.levels}
      data-sound-levels={playing ? "playing" : "paused"}
      data-look="drawn"
      aria-hidden="true"
    >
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

/**
 * The tutor's mark. It rests unless asked: change `play` to run it once (see TutorLauncher for when
 * that happens). Colourful: Bulle. Drawn: the same idea in the ink of the page, three dots rising
 * one after another in a bubble. Under reduced motion neither moves.
 */
export function TutorMark({ play = 0, frame }: { play?: number; frame?: number }) {
  const lottie = useContext(MarkLook) === "lottie";
  const bubble = (
    <svg key={play} viewBox="0 0 24 24" className={s.bubble}>
      <path d="M12 3.5c-4.9 0-8.5 3.3-8.5 7.6 0 2.2 1 4.2 2.6 5.6L5.3 20.5l4.2-1.8c.8.2 1.6.3 2.5.3 4.9 0 8.5-3.3 8.5-7.9s-3.6-7.6-8.5-7.6Z" />
      {[8, 12, 16].map((x, order) => (
        <circle
          key={x}
          cx={x}
          cy="11.2"
          r="1.25"
          className={play > 0 ? "motion-bulle" : undefined}
          style={{ "--motion-order": order } as CSSProperties}
        />
      ))}
    </svg>
  );
  if (!lottie)
    return (
      <span className={s.tutorDrawn} data-tutor-mark="drawn" aria-hidden="true">
        {bubble}
      </span>
    );
  return (
    <span className={s.tutor} data-tutor-mark="lottie" aria-hidden="true">
      <LottieMark name="tutor" active={false} replay={play} frame={frame} className={s.art} fallback={bubble} />
    </span>
  );
}
