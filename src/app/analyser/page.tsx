import AnswerAnalysisView from "@/components/answer-analysis/AnswerAnalysisView";
import type { AnalysisSource } from "@/lib/quiz/answer-analysis";

const sources: AnalysisSource[] = ["activity", "practice", "reading_exam", "competency_exam", "quiz"];

/** Analyser mes réponses: one finished attempt, on stored data. `?source=&id=` name the attempt. */
export default async function AnalyserPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string; id?: string }>;
}) {
  const { source, id } = await searchParams;
  return (
    <AnswerAnalysisView
      source={sources.includes(source as AnalysisSource) ? (source as AnalysisSource) : null}
      id={id || null}
    />
  );
}
