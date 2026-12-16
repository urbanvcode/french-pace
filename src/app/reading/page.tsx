// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import SkillLanding from "@/components/landing/SkillLanding";
import { getSkillLanding } from "@/lib/server/skill-landing";

export const dynamic = "force-dynamic";

/** Compréhension écrite: the next text to read, ways to start one, and the library (12.2). */
export default async function Reading() {
  const { items } = await getSkillLanding("reading");
  return <SkillLanding skill="reading" items={items} />;
}
