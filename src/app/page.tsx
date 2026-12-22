// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import Dashboard from "@/components/dashboard/Dashboard";
import { getDashboardDiscoveries } from "@/lib/dashboard-discoveries";
import { getDashboardSummary } from "@/lib/dashboard-summary";
import { getRoad } from "@/lib/progress-summary";
import { localDate } from "@/lib/schedule/planner";
import { savedLearnerProfile } from "@/lib/server/learner-profile";
import { loadStreak } from "@/lib/server/streak-data";

export const dynamic = "force-dynamic";

export default async function Home() {
  const now = new Date();
  const today = localDate(now);
  const [data, discoveries, road, streak, profile] = await Promise.all([getDashboardSummary(now), getDashboardDiscoveries(now), getRoad(today), loadStreak(today), savedLearnerProfile()]);
  return <Dashboard data={data} discoveries={discoveries} road={road} streak={streak} name={profile.name} hour={now.getHours()} />;
}
