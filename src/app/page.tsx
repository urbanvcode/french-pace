import Dashboard from "@/components/dashboard/Dashboard";
import { getDashboardSummary } from "@/lib/dashboard-summary";

export const dynamic = "force-dynamic";

export default async function Home() {
  const data = await getDashboardSummary();
  return <Dashboard data={data} />;
}
