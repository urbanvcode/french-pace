// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties } from "react";
import type { SkillId } from "@/lib/skill-appearance";
import s from "./SkillMeter.module.css";

/**
 * One competence's done against its planned amount (12.13c: « Vos compétences »). The planned
 * amount is a soft track in the competence's own tint, the done part fills it in the full colour
 * with a small mark at its end, and it grows once on arrival (after `--motion-order` × the
 * stagger, set by the caller). A native <progress> carries the meaning for assistive technology.
 */
export default function SkillMeter({
  skill,
  value,
  max,
  label,
  className = "",
}: {
  skill: SkillId;
  value: number;
  max: number;
  label: string;
  className?: string;
}) {
  const share = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <span
      className={`${s.meter} ${className}`}
      data-skill={skill}
      data-empty={max <= 0 || undefined}
      data-part="skill-meter"
      style={{ "--meter-share": share } as CSSProperties}
    >
      <span className={s.fill} />
      {share > 0 && <span className={s.end} aria-hidden="true" />}
      <progress max={Math.max(1, max)} value={value} aria-label={label} />
    </span>
  );
}
