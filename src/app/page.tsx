// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import Dashboard from "@/components/dashboard/Dashboard";
import { getDashboardSummary } from "@/lib/dashboard-summary";
import { getDashboardDiscoveries } from "@/lib/dashboard-discoveries";

export const dynamic = "force-dynamic";

export default async function Home() {
  const now = new Date();
  const [data, discoveries] = await Promise.all([
    getDashboardSummary(now),
    getDashboardDiscoveries(now),
  ]);
  return <Dashboard data={data} discoveries={discoveries} />;
}
