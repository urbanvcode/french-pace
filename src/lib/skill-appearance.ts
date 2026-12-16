// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The one source of competence identity: set A · Atelier, chosen by the user on 2026-11-05. Data
 * only, so server code can import it; the icons are in src/components/ui/skill-icons.ts. The
 * --skill-* variables in src/styles/tokens.css mirror these tones, and
 * tests/design-tokens.test.ts fails if they drift.
 *
 * Each competence has one hue, with a lighter tone of it for dark mode.
 */
export const skillTones = {
  listening: { light: "#0e32a8", dark: "#719dff" },
  speaking: { light: "#9c2aa5", dark: "#d58fdb" },
  reading: { light: "#157191", dark: "#aaeefc" },
  writing: { light: "#b4491c", dark: "#f2a47e" },
  grammar: { light: "#634ddc", dark: "#c9b5fa" },
  vocabulary: { light: "#bf1c5a", dark: "#fba5b3" },
} as const;

/** For CSS values. These follow the theme, so don't parse them as hex; use skillTones for that. */
export const skillColors = {
  listening: "var(--skill-listening)",
  speaking: "var(--skill-speaking)",
  reading: "var(--skill-reading)",
  writing: "var(--skill-writing)",
  grammar: "var(--skill-grammar)",
  vocabulary: "var(--skill-vocabulary)",
  // Daily French has no competence, so it takes the flag colour (DESIGN-LANGUAGE.md, Colour).
  "daily-french": "var(--tint-flag-a)",
} as const;

export type SkillId =
  "listening" | "speaking" | "reading" | "writing" | "grammar" | "vocabulary";

export type SkillAppearance = {
  id: SkillId;
  /** Navigation and headings. */
  label: string;
  /** Tight spaces only. Never "Oral" or "Écrit", which read as either skill. */
  shortLabel: string;
  /** The tone for light mode. */
  colour: string;
  /** The tone for dark mode. */
  colourDark: string;
};

const skill = (
  id: SkillId,
  label: string,
  shortLabel: string,
): SkillAppearance => ({
  id,
  label,
  shortLabel,
  colour: skillTones[id].light,
  colourDark: skillTones[id].dark,
});

export const skills: Record<SkillId, SkillAppearance> = {
  listening: skill("listening", "Compréhension orale", "Écoute"),
  speaking: skill("speaking", "Expression orale", "Parole"),
  reading: skill("reading", "Compréhension écrite", "Lecture"),
  writing: skill("writing", "Expression écrite", "Écriture"),
  grammar: skill("grammar", "Grammaire", "Grammaire"),
  vocabulary: skill("vocabulary", "Vocabulaire", "Vocabulaire"),
};

export function skillColorFor(skill: string) {
  return skillColors[skill as keyof typeof skillColors] || "var(--ink-muted)";
}
