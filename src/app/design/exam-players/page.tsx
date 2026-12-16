// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { SkillId } from "@/lib/skill-appearance";
import ExamPlayersSample, { type Screen } from "./ExamPlayersSample";

/**
 * 13.7 and 13.8: two directions for each exam player, for the user to pick from. `?screen=comprehension|expression`,
 * `&v=a|b` (A keeps the layout and restyles it, B rethinks it), `&skill=`, `&state=` and `&mode=practice|simulation`.
 */
export default async function ExamPlayersPage({
  searchParams,
}: {
  searchParams: Promise<{ screen?: string; v?: string; skill?: string; state?: string; mode?: string }>;
}) {
  const p = await searchParams;
  const screen: Screen = p.screen === "expression" ? "expression" : "comprehension";
  const skills: SkillId[] = screen === "comprehension" ? ["reading", "listening"] : ["writing", "speaking"];
  const skill = skills.includes(p.skill as SkillId) ? (p.skill as SkillId) : skills[0];
  return (
    <ExamPlayersSample
      screen={screen}
      v={p.v === "b" ? "b" : "a"}
      skill={skill}
      state={p.state || (skill === "speaking" ? "prep" : "player")}
      mode={p.mode === "simulation" ? "simulation" : "practice"}
    />
  );
}
