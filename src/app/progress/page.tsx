import ProgressPage from "@/components/progress/ProgressPage";
import { getProgressSummary } from "@/lib/progress-summary";

export const dynamic = "force-dynamic";

export default async function Progress() {
  return <ProgressPage data={await getProgressSummary()} />;
}
