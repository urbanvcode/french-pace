// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { skills, type SkillId } from "@/lib/skill-appearance";
import { parts, type ShellPartName } from "./parts";
import ShellSample from "./ShellSample";

/**
 * The 9.4 shared shell on sample data. `?part=landing|setup|progress|partial|history` shows one
 * piece (landing also takes `&skill=`); with no part everything is stacked for review.
 */
export default async function ShellPage({
  searchParams,
}: {
  searchParams: Promise<{ part?: string; skill?: string }>;
}) {
  const { part, skill } = await searchParams;
  const shown = part && part in parts ? (part as ShellPartName) : null;
  const skillId = skill && skill in skills ? (skill as SkillId) : "reading";
  return <ShellSample part={shown} skill={skillId} />;
}
