export const skillColors = {
  listening: "#497bd0",
  speaking: "#ab64bb",
  reading: "#398676",
  writing: "#bc793c",
  grammar: "#7973ca",
  vocabulary: "#bd607f",
  "daily-french": "#484850",
} as const;

export function skillColorFor(skill: string) {
  return skillColors[skill as keyof typeof skillColors] || "#484850";
}
