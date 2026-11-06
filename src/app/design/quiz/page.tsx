import type { QuizMode } from "@/components/quiz-system";
import QuizSample from "./QuizSample";
import type { SampleFault } from "./sample-adapter";

const modes: QuizMode[] = ["practice-immediate", "practice-batch", "exam", "review"];
const knownFaults: SampleFault[] = ["save", "conflict", "grade", "finish", "load"];

/**
 * The 10.1 quiz shell on a plain sample renderer. `?mode=` picks the mode; for tests and review,
 * `&n=` sets the question count, `&delay=` slows the fake server (ms), `&fail=save,grade` starts
 * with those faults on, and `&retry=1` offers another try.
 */
export default async function QuizPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; n?: string; delay?: string; fail?: string; retry?: string }>;
}) {
  const { mode, n, delay, fail, retry } = await searchParams;
  return (
    <QuizSample
      mode={modes.includes(mode as QuizMode) ? (mode as QuizMode) : "practice-immediate"}
      count={Math.min(Math.max(Number(n) || 5, 1), 60)}
      delay={Math.max(Number(delay) || 0, 0)}
      initialFaults={knownFaults.filter((fault) => fail?.split(",").includes(fault))}
      retryable={retry === "1"}
    />
  );
}
