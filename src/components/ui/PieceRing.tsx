// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties, ReactNode } from "react";
import s from "./PieceRing.module.css";

export type PieceTone = "right" | "partial" | "wrong" | "plain" | "done";
const RADIUS = 44, GAP = 9, AROUND = 2 * Math.PI * RADIUS;

/**
 * Something finished, as a ring its parts make: one piece for each question of a quiz, in its verdict's
 * colour, or for each activity of a day. With `play` each closes after the one before, once, and what it
 * holds settles with the last. It took the place of the ball that floated beside a result (24 Dec 2026).
 */
export default function PieceRing({ pieces, play = false, size = "lg", children }: { pieces: PieceTone[]; play?: boolean; size?: "md" | "lg"; children?: ReactNode }) {
  const share = AROUND / Math.max(1, pieces.length), long = pieces.length > 1 ? Math.max(1, share - GAP) : AROUND;
  return (
    <span className={s.ring} data-size={size} data-piece-ring={play ? "play" : ""} style={{ "--count": pieces.length } as CSSProperties}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {pieces.map((tone, index) => (
          <g key={index} transform={`rotate(${(360 * index) / pieces.length - 90 + (180 * (share - long)) / AROUND} 50 50)`}>
            <circle cx="50" cy="50" r={RADIUS} strokeDasharray={`${long} ${AROUND}`} />
            <circle cx="50" cy="50" r={RADIUS} strokeDasharray={`${long} ${AROUND}`} data-tone={tone} className={play ? "motion-piece" : undefined} style={{ "--long": long, "--at": index } as CSSProperties} />
          </g>
        ))}
      </svg>
      <span className={`${s.held} ${play ? "motion-settle-in" : ""}`}>{children}</span>
    </span>
  );
}
