// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ElementType, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { SkillId } from "@/lib/skill-appearance";
import { iconSize } from "./icons";
import s from "./SectionHeading.module.css";

/**
 * A panel's small heading with a coloured icon before it (home readability pass). The icon takes the
 * competence's colour when the panel belongs to one, otherwise one of the flag colours. The words
 * stay in the label role, so the icon is the only colour. Use it for headings, not for every row.
 */
export default function SectionHeading({
  as: Tag = "h2",
  icon: Icon,
  tone,
  children,
  className = "",
}: {
  as?: ElementType;
  /** A name from icons.ts or skill-icons.ts. */
  icon: LucideIcon;
  /** A competence, or "flag-1" / "flag-3" for a panel that is no competence. */
  tone: SkillId | "flag-1" | "flag-3";
  children: ReactNode;
  className?: string;
}) {
  return (
    <Tag className={`${s.heading} ${className}`} data-tone={tone}>
      <Icon size={iconSize.sm} aria-hidden="true" className={s.icon} />
      <span>{children}</span>
    </Tag>
  );
}

/** A small mark leading a row that is a type of thing (a news source, a resumable activity). */
export function RowMark({
  icon: Icon,
  tone,
  size = "md",
}: {
  icon: LucideIcon;
  tone: SkillId | "flag-1" | "flag-3";
  /** "lg" for a tile that is a way in, such as the ways to start something on a skill landing. */
  size?: "md" | "lg";
}) {
  return (
    <span className={`${s.rowMark} ${size === "lg" ? s.rowMarkLarge : ""}`} data-tone={tone} aria-hidden="true">
      <Icon size={size === "lg" ? iconSize.lg : iconSize.sm} />
    </span>
  );
}
