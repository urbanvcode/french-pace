// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import SkillLanding from "@/components/landing/SkillLanding";
import { getSkillLanding } from "@/lib/server/skill-landing";

export const dynamic = "force-dynamic";

/** Compréhension orale: the next session to do, ways to start one, and the library (12.2). */
export default async function Listening() {
  const { items } = await getSkillLanding("listening");
  return <SkillLanding skill="listening" items={items} />;
}
