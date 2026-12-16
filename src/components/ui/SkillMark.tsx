// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import type { SkillId } from "@/lib/skill-appearance";
import { skillIcons } from "./skill-icons";
import s from "./SkillMark.module.css";

/**
 * The small coloured competence icon. All colour comes from --skill-*, so one source drives every
 * screen. Learning cards use this rather than a coloured side border.
 */
export default function SkillMark({
  skill,
  size = "md",
  icon,
  title,
  className = "",
  quiet = false,
}: {
  skill: SkillId;
  size?: "sm" | "md" | "lg";
  /** For comparing icon options; screens leave it out. */
  icon?: LucideIcon;
  /** Give it when no visible label sits beside the mark. */
  title?: string;
  className?: string;
  /** In the quiet ink instead of the competence's colour, for work that is done (12.15). */
  quiet?: boolean;
}) {
  const Icon = icon ?? skillIcons[skill];
  return (
    <span
      className={`${s.mark} ${s[size]} ${className}`}
      style={{ "--mark-colour": quiet ? "var(--ink-muted)" : `var(--skill-${skill})` } as CSSProperties}
      role={title ? "img" : undefined}
      aria-label={title ?? undefined}
      aria-hidden={title ? undefined : true}
      data-skill={skill}
    >
      <Icon />
    </span>
  );
}
