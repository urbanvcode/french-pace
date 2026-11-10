import { getSkillLanding } from "@/lib/server/skill-landing";
import LandingsSample from "./LandingsSample";

export const dynamic = "force-dynamic";

/**
 * Chunk 12.2, part 1: two directions for the skill landings, on real data, for the user to pick.
 * Dev only (the /design layout answers 404 in production). Removed when the real landings are built.
 */
export default async function LandingsSamplePage() {
  const data = await Promise.all((["listening", "reading", "writing"] as const).map((skill) => getSkillLanding(skill)));
  return <LandingsSample data={data} />;
}
