// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { skills, type SkillId } from "@/lib/skill-appearance";

/** A competence the app knows, or null for anything else (« Pratique », old data). */
export const skillIdOf = (key: string): SkillId | null =>
  Object.hasOwn(skills, key) ? (key as SkillId) : null;
