// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { SkillId } from "@/lib/skill-appearance";
import s from "./ProgressRing.module.css";

/**
 * How far along something is, as a small ring (12.2): a quiz's score, a draft's words against the
 * task's length. The ring fills once when it arrives (`motion-ring`), and stays still after. With no
 * value it is a dashed circle: nothing done yet. The words beside it carry the meaning; give `label`
 * when nothing else does.
 */
export default function ProgressRing({
  value,
  max = 1,
  tone,
  label,
  className = "",
}: {
  /** Leave it out for « not started ». */
  value?: number;
  max?: number;
  /** A competence for the fill; otherwise the page's ink. */
  tone?: SkillId;
  label?: string;
  className?: string;
}) {
  const share = value === undefined || max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));
  const empty = value === undefined;
  return (
    <span
      className={`${s.ring} ${className}`}
      data-tone={tone}
      data-empty={empty || undefined}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg viewBox="0 0 36 36">
        <circle className={s.track} cx="18" cy="18" r="15" pathLength={100} />
        {!empty && (
          <circle
            className={`${s.fill} motion-ring`}
            cx="18"
            cy="18"
            r="15"
            pathLength={100}
            strokeDasharray={`${Math.round(share * 100)} 100`}
          />
        )}
      </svg>
    </span>
  );
}
