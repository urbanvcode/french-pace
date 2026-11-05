/**
 * The one source of competence identity. Data only, so server code can import it; the icons are
 * in src/components/ui/skill-icons.ts. The --skill-* variables in src/styles/tokens.css mirror
 * these colours, and tests/design-tokens.test.ts fails if they drift.
 *
 * PLACEHOLDER: colours, labels and short labels are today's values, not final. The user chooses
 * the final ones from the 9.1b samples.
 */
export const skillColors = {
  listening: "#497bd0",
  speaking: "#ab64bb",
  reading: "#398676",
  writing: "#bc793c",
  grammar: "#7973ca",
  vocabulary: "#bd607f",
  "daily-french": "#484850",
} as const;

export type SkillId =
  "listening" | "speaking" | "reading" | "writing" | "grammar" | "vocabulary";

export type SkillAppearance = {
  id: SkillId;
  /** Navigation and headings. */
  label: string;
  /** Tight spaces only. Today's Planifier labels; "Oral" and "Écrit" are under review. */
  shortLabel: string;
  colour: string;
};

const skill = (
  id: SkillId,
  label: string,
  shortLabel: string,
): SkillAppearance => ({
  id,
  label,
  shortLabel,
  colour: skillColors[id],
});

export const skills: Record<SkillId, SkillAppearance> = {
  listening: skill("listening", "Compréhension orale", "Écoute"),
  speaking: skill("speaking", "Expression orale", "Oral"),
  reading: skill("reading", "Compréhension écrite", "Lecture"),
  writing: skill("writing", "Expression écrite", "Écrit"),
  grammar: skill("grammar", "Grammaire", "Grammaire"),
  vocabulary: skill("vocabulary", "Vocabulaire", "Vocabulaire"),
};

export function skillColorFor(skill: string) {
  return skillColors[skill as keyof typeof skillColors] || "#484850";
}
