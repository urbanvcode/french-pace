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
}: {
  skill: SkillId;
  size?: "sm" | "md" | "lg";
  /** For comparing icon options; screens leave it out. */
  icon?: LucideIcon;
  /** Give it when no visible label sits beside the mark. */
  title?: string;
  className?: string;
}) {
  const Icon = icon ?? skillIcons[skill];
  return (
    <span
      className={`${s.mark} ${s[size]} ${className}`}
      style={{ "--mark-colour": `var(--skill-${skill})` } as CSSProperties}
      role={title ? "img" : undefined}
      aria-label={title ?? undefined}
      aria-hidden={title ? undefined : true}
      data-skill={skill}
    >
      <Icon />
    </span>
  );
}
