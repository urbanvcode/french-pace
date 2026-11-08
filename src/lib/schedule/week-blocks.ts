import { skills, type SkillId } from "@/lib/skill-appearance";

/** A competence the app knows, or null for anything else (« Pratique », old data). */
export const skillIdOf = (key: string): SkillId | null =>
  Object.hasOwn(skills, key) ? (key as SkillId) : null;

const ORDER = Object.keys(skills);
/** The share of a week's validated time a competence needs before it gets its own colour. */
export const BLOCK_MIN_SHARE = 0.15;
export const BLOCK_MAX = 3;

/**
 * The Planifier's week segment, divided by competence (user, 2026-11-08), kept clean (same day): the
 * same order every week, and only the competences that make up a real part of what was done, at most
 * three, so a little practice never turns into slivers. The blocks share the validated width.
 */
export function weekBlocks(bySkill: Map<string, number>, total: number): [SkillId, number][] {
  if (total <= 0) return [];
  return [...bySkill]
    .filter((entry): entry is [SkillId, number] => !!skillIdOf(entry[0]) && entry[1] / total >= BLOCK_MIN_SHARE)
    .sort((a, b) => b[1] - a[1])
    .slice(0, BLOCK_MAX)
    .sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
}
