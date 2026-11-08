import { getProgressSummary } from "@/lib/progress-summary";
import ProgressSample from "./ProgressSample";

export const dynamic = "force-dynamic";

/** Two directions for « Mes progrès » (12.14), on real data, for the user to pick one. */
export default async function ProgressSamplePage({
  searchParams,
}: {
  searchParams: Promise<{ direction?: string }>;
}) {
  const { direction } = await searchParams;
  const data = await getProgressSummary();
  return <ProgressSample direction={direction === "b" ? "b" : "a"} data={data} />;
}
