// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  BookOpen,
  Headphones,
  Languages,
  Mic,
  PenLine,
  SpellCheck,
  type LucideIcon,
} from "lucide-react";
import type { SkillId } from "@/lib/skill-appearance";

/**
 * Icon per competence, kept apart from skill-appearance.ts so server code can read that file
 * without pulling in React.
 *
 * PLACEHOLDER: today's most common icons. The user chooses the final ones from the 9.1b samples.
 */
export const skillIcons: Record<SkillId, LucideIcon> = {
  listening: Headphones,
  speaking: Mic,
  reading: BookOpen,
  writing: PenLine,
  grammar: SpellCheck,
  vocabulary: Languages,
};
