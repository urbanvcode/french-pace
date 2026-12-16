// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties, ReactNode } from "react";
import type { SkillId } from "@/lib/skill-appearance";
import s from "./RingMeter.module.css";

/**
 * A share drawn as a ring (12.13c: the Planifier's four numbers and the day's goal). It draws itself
 * once on arrival and glides when the share changes; reduced motion shows it at once. The colour is
 * a flag tone for things of no competence, or a competence's. Put a short value inside if it helps.
 */
export default function RingMeter({
  share,
  tone = "flag-1",
  size = "md",
  children,
  className = "",
}: {
  /** From 0 to 1. */
  share: number;
  tone?: "flag-1" | "flag-3" | SkillId;
  /** "lg" leads a screen, such as a finished test's score (quiz results catch-up). */
  size?: "sm" | "md" | "lg";
  children?: ReactNode;
  className?: string;
}) {
  const value = Math.round(Math.max(0, Math.min(1, share)) * 100);
  return (
    <span className={`${s.ring} ${s[size]} ${className}`} data-tone={tone} data-part="ring-meter" aria-hidden="true">
      <svg viewBox="0 0 36 36">
        <circle className={s.track} cx="18" cy="18" r="15" pathLength={100} />
        <circle
          className={s.fill}
          cx="18"
          cy="18"
          r="15"
          pathLength={100}
          style={{ "--ring-share": value } as CSSProperties}
        />
      </svg>
      {children && <span className={s.inside}>{children}</span>}
    </span>
  );
}
