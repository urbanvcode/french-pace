// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import AnswerAnalysisView from "@/components/answer-analysis/AnswerAnalysisView";
import PageWash from "@/components/ui/PageWash";
import type { AnalysisSource } from "@/lib/quiz/answer-analysis";

const sources: AnalysisSource[] = [
  "activity",
  "practice",
  "reading_exam",
  "competency_exam",
  "quiz",
  "writing",
];

/** Analyser mes réponses: one finished attempt, on stored data. `?source=&id=` name the attempt, and `&question=` opens at one question. */
export default async function AnalyserPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string; id?: string; question?: string }>;
}) {
  const { source, id, question } = await searchParams;
  return (
    <>
      <PageWash />
      <AnswerAnalysisView
        source={
          sources.includes(source as AnalysisSource)
            ? (source as AnalysisSource)
            : null
        }
        id={id || null}
        question={question || null}
      />
    </>
  );
}
