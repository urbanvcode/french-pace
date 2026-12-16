// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { getExamOverview } from "@/lib/server/exam-overview";
import { loadAnswerAnalysis } from "@/lib/server/answer-analysis";
import { toReviewItem, asLeftBlank } from "@/components/quiz-system/results";
import type { AnalysisSource } from "@/lib/quiz/answer-analysis";
import { db } from "@/lib/db";
import ExamSamples, { type SampleBilan } from "./ExamSamples";

export const dynamic = "force-dynamic";

/**
 * 13.9 samples, for the user to pick a direction: A keeps today's layout and restyles it, B rethinks
 * it. Both read the real sets, attempts and one real finished attempt's answers from this copy's
 * database; what isn't wired yet is said on the page.
 */
export default async function ExamSamplesPage() {
  const overview = await getExamOverview();
  const finished = overview.attempts.filter((a) => a.status === "completed" && a.estimate && a.right !== null);
  const comprehension = finished.filter((a) => a.skill === "reading" || a.skill === "listening");
  const pick = comprehension.find((a) => a.estimate?.status === "provisional") ?? comprehension[0] ?? null;
  let bilan: SampleBilan | null = null;
  if (pick) {
    const source: AnalysisSource = pick.skill === "reading" ? "reading_exam" : "competency_exam";
    try {
      const analysis = await loadAnswerAnalysis(source, pick.id);
      const row = await db.practiceSession.findUnique({ where: { id: pick.id } });
      const state = JSON.parse(row?.metaJson || "{}");
      bilan = {
        attempt: pick,
        source,
        estimate: state.result?.estimate,
        unanswered: state.result?.unanswered ?? 0,
        items: analysis.questions.map(toReviewItem).map(asLeftBlank),
      };
    } catch {
      bilan = null;
    }
  }
  return <ExamSamples overview={overview} bilan={bilan} />;
}
