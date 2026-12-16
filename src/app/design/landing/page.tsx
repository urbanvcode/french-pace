// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { skills, type SkillId } from "@/lib/skill-appearance";
import LandingToday from "./LandingToday";

export default async function LandingSample({
  searchParams,
}: {
  searchParams: Promise<{ skill?: string }>;
}) {
  const { skill } = await searchParams;
  const shown = skill && skill in skills ? (skill as SkillId) : "reading";
  return <LandingToday skill={shown} />;
}
