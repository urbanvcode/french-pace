// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import s from "./FlameMascot.module.css";

export type FlameMood = "asleep" | "happy" | "cheer" | "worried";
export type FlameTier = "none" | "ember" | "flame" | "blue" | "violet";

/** The streak's stage by length: étincelle (1–6), flamme (7–29), brasier (30–99), grand feu (100+). */
export function flameTier(days: number): FlameTier {
  if (days <= 0) return "none";
  if (days < 7) return "ember";
  if (days < 30) return "flame";
  if (days < 100) return "blue";
  return "violet";
}
export const TIER_NAMES: Record<FlameTier, string> = {
  none: "Éteinte",
  ember: "Étincelle",
  flame: "Flamme",
  blue: "Brasier",
  violet: "Grand feu",
};

/**
 * The streak's mascot (30 Nov 2026): the flame itself, alive. Asleep and grey until today counts,
 * happy when lit, cheering at a milestone, worried when the streak is at risk. Its colour follows
 * the tier. Drawn in SVG from tokens; it flickers gently while lit (none under reduced motion).
 */
export default function FlameMascot({
  days,
  mood = days > 0 ? "happy" : "asleep",
  size = 96,
  play = 0,
  className = "",
}: {
  days: number;
  mood?: FlameMood;
  /** Its height in pixels; the width follows. */
  size?: number;
  /** Change it to replay the mood's entrance (a hop for cheer, a shake for worried, a lighting for happy). */
  play?: number;
  className?: string;
}) {
  const tier = mood === "asleep" ? "none" : flameTier(Math.max(1, days));
  return (
    <span
      key={play}
      className={`${s.mascot} ${className}`}
      data-tier={tier}
      data-mood={mood}
      data-played={play ? "" : undefined}
      style={{ "--mascot-size": `${size}px` } as CSSProperties}
      aria-hidden="true"
      data-part="flame-mascot"
    >
      <svg viewBox="0 0 100 120" className={s.body}>
        <path
          className={s.outer}
          d="M50 4C62 26 86 40 86 74C86 100 69 116 50 116C31 116 14 100 14 74C14 54 26 42 33 27C36 44 41 51 46 53C43 35 45 19 50 4Z"
        />
        <path
          className={s.inner}
          d="M50 46C59 60 70 69 70 87C70 102 61 110 50 110C39 110 30 102 30 87C30 75 38 67 43 58C45 66 48 69 51 70C49 62 49 54 50 46Z"
        />
        <g className={s.face}>
          {mood === "asleep" ? (
            <>
              <path d="M36 82Q41 86 46 82" />
              <path d="M54 82Q59 86 64 82" />
              <path d="M46 96Q50 98 54 96" />
            </>
          ) : mood === "cheer" ? (
            <>
              <path d="M35 84Q41 76 47 84" />
              <path d="M53 84Q59 76 65 84" />
              <path className={s.mouthOpen} d="M40 92Q50 106 60 92Z" />
            </>
          ) : (
            <>
              <ellipse className={s.eye} cx="41" cy="81" rx="4.6" ry="6.2" />
              <ellipse className={s.eye} cx="59" cy="81" rx="4.6" ry="6.2" />
              <circle className={s.glint} cx="42.6" cy="78.6" r="1.6" />
              <circle className={s.glint} cx="60.6" cy="78.6" r="1.6" />
              {mood === "worried" ? (
                <>
                  <path d="M34 74L46 69" />
                  <path d="M66 74L54 69" />
                  <path d="M42 98Q46 94 50 98Q54 94 58 98" />
                </>
              ) : (
                <path d="M42 93Q50 101 58 93" />
              )}
            </>
          )}
        </g>
        {mood === "asleep" && (
          // « z z »: drawn, not text, so they are decoration only.
          <g className={s.zzz}>
            <path d="M74 22h9l-9 10h9" />
            <path d="M86 6h7l-7 8h7" />
          </g>
        )}
        {mood !== "asleep" && (
          <>
            <circle className={s.cheek} cx="32" cy="91" r="4.5" />
            <circle className={s.cheek} cx="68" cy="91" r="4.5" />
          </>
        )}
      </svg>
      {(tier === "blue" || tier === "violet") && <span className={s.glow} />}
      {tier === "violet" && <span className={`${s.glow} ${s.wide}`} />}
    </span>
  );
}
