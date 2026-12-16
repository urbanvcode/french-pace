// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { getExamOverview } from "@/lib/server/exam-overview";
import ExamOverview from "@/components/exams/ExamOverview";

export const dynamic = "force-dynamic";

/** The exams page (13.9): where you stand, open attempts, then every series and attempt. */
export default async function Exams({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const [overview, { view }] = await Promise.all([getExamOverview(), searchParams]);
  return <ExamOverview overview={overview} initialView={view === "attempts" ? "attempts" : "sets"} />;
}
