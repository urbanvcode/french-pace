// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import s from "./PlayPauseMark.module.css";

/**
 * Play and pause as one soft, filled mark (icons pass, 11 Nov): two rounded pieces that are the
 * pause's two bars, and fold into the play triangle when it stops. The change is the animation; it
 * never moves at rest, and under reduced motion it simply swaps. Its colour is the button's.
 * `progress` (0 to 1), when given, draws how far the sound has played as a ring around it.
 */
export default function PlayPauseMark({
  playing,
  progress,
}: {
  /** True while sound plays: it shows pause, the action a press takes. */
  playing: boolean;
  progress?: number;
}) {
  return (
    <span className={s.mark} data-play-mark={playing ? "pause" : "play"} aria-hidden="true">
      {progress !== undefined && (
        <svg viewBox="0 0 40 40" className={s.ring}>
          <circle cx="20" cy="20" r="18" className={s.track} pathLength={1} />
          <circle
            cx="20"
            cy="20"
            r="18"
            className={s.arc}
            pathLength={1}
            strokeDasharray={`${Math.min(1, Math.max(0, progress))} 1`}
          />
        </svg>
      )}
      <svg viewBox="0 0 24 24" className={s.glyph}>
        <path className={s.left} />
        <path className={s.right} />
      </svg>
    </span>
  );
}

/** Stop, drawn the same way: one soft rounded square. */
export function StopMark() {
  return (
    <span className={s.mark} data-play-mark="stop" aria-hidden="true">
      <svg viewBox="0 0 24 24" className={s.glyph}>
        <rect x="7" y="7" width="10" height="10" rx="2.6" className={s.stop} />
      </svg>
    </span>
  );
}
