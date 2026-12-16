// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties } from "react";
import { skills, type SkillId } from "@/lib/skill-appearance";
import s from "./SkillBar.module.css";

/**
 * A count or a time divided by competence (12.14): one quiet track whose filled part is `share` of
 * its width, split in each competence's colour, in the same order everywhere. `other` is the part no
 * competence owns (a guided conversation, old data), in a quiet ink. It grows in with motion-grow.
 */
export default function SkillBar({
  parts,
  other = 0,
  share = 1,
  label,
  className = "",
}: {
  parts: Partial<Record<SkillId, number>>;
  other?: number;
  share?: number;
  /** What the bar says, for assistive technology. Leave it out when the row's text already says it. */
  label?: string;
  className?: string;
}) {
  const order = (Object.keys(skills) as SkillId[]).filter((id) => (parts[id] || 0) > 0);
  return (
    <span
      className={`${s.bar} ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-part="skill-bar"
    >
      <span className={`${s.fill} motion-grow`} style={{ "--bar-share": Math.max(0, Math.min(1, share)) } as CSSProperties}>
        {order.map((id) => (
          <span
            key={id}
            className={s.segment}
            style={{ flexGrow: parts[id], "--segment-colour": `var(--skill-${id})` } as CSSProperties}
          />
        ))}
        {other > 0 && <span className={`${s.segment} ${s.other}`} style={{ flexGrow: other }} />}
      </span>
    </span>
  );
}
