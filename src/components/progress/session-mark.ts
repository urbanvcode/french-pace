// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { LucideIcon } from "lucide-react";
import { ConversationIcon, LessonIcon, RevisionIcon } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import { skills, type SkillId } from "@/lib/skill-appearance";

/**
 * A latest session's mark: its competence when it has one (by its label or kind), else what it was.
 * Shared by « Mes progrès » and home's progress panel, so a session wears the same mark in both.
 */
export function sessionMark(item: { kind: string; label: string }): {
  icon: LucideIcon;
  tone: SkillId | "flag-1";
} {
  const byLabel = (Object.keys(skills) as SkillId[]).find(
    (id) => skills[id].label === item.label || skills[id].shortLabel === item.label,
  );
  const id = byLabel || (item.kind === "writing" ? "writing" : item.kind === "speaking" ? "speaking" : undefined);
  if (id) return { icon: skillIcons[id], tone: id };
  return {
    icon: item.kind === "conversation" ? ConversationIcon : item.kind === "revision" ? RevisionIcon : LessonIcon,
    tone: "flag-1",
  };
}
