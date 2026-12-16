// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizMode } from "@/components/quiz-system";
import QuizSample from "./QuizSample";
import { resultStates, type ResultState } from "./results-samples";
import type { SampleFault } from "./sample-adapter";

const modes: QuizMode[] = ["practice-immediate", "practice-batch", "exam", "review"];
const knownFaults: SampleFault[] = ["save", "conflict", "grade", "finish", "load"];

/**
 * The quiz shell with the choice renderer. `?mode=` picks the mode; for tests and review, `&n=` sets
 * the question count, `&delay=` slows the fake server (ms), `&fail=save,grade` starts with those
 * faults on, and `&retry=1` offers another try. `&set=real` uses real stored questions, `&only=a,b`
 * picks shapes by name from `choice-samples.json`, and `&english=1` opens with translations on.
 * `&results=` opens on a finished attempt's results; the states are in `results-samples.ts`.
 */
export default async function QuizPage({
  searchParams,
}: {
  searchParams: Promise<{
    mode?: string;
    n?: string;
    delay?: string;
    fail?: string;
    retry?: string;
    set?: string;
    only?: string;
    english?: string;
    results?: string;
  }>;
}) {
  const { mode, n, delay, fail, retry, set, only, english, results } = await searchParams;
  return (
    <QuizSample
      mode={modes.includes(mode as QuizMode) ? (mode as QuizMode) : "practice-immediate"}
      count={Math.min(Math.max(Number(n) || 5, 1), 60)}
      delay={Math.max(Number(delay) || 0, 0)}
      initialFaults={knownFaults.filter((fault) => fail?.split(",").includes(fault))}
      retryable={retry === "1"}
      set={set === "real" ? "real" : "plain"}
      only={only ?? ""}
      english={english === "1"}
      results={resultStates.includes(results as ResultState) ? (results as ResultState) : null}
    />
  );
}
