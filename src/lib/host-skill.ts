// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { skillColors, type SkillId } from "@/lib/skill-appearance";

/**
 * The competence of the screen an element sits on, for a popup that takes its host's colour (the
 * word cards, 12.19: "neutral, the tint follows the screen the card opens on"). The nearest
 * `[data-skill]` around the element wins, then the page's wash. Screens with no one competence, such
 * as home, return nothing and the popup stays neutral.
 */
export function hostSkill(element: Element | null | undefined): SkillId | undefined {
  if (typeof document === "undefined") return undefined;
  const own = element?.closest<HTMLElement>("[data-skill]")?.dataset.skill;
  const page = document.querySelector<HTMLElement>(".page-wash[data-skill]")?.dataset.skill;
  for (const id of [own, page]) if (id && id in skillColors) return id as SkillId;
  return undefined;
}

/** The tint a popup paints its marks with: the host's competence colour, a token reference. */
export function hostTint(skill: SkillId | undefined): string | undefined {
  return skill ? skillColors[skill] : undefined;
}
