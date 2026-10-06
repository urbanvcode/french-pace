import type { Config, Unit } from "./competency-exam";
import { estimateComprehension, type LevelEstimate } from "./exam-scoring";
export type Turn = {
  role: "candidate" | "examiner";
  text: string;
  audioUrl?: string;
  at: number;
};
export type AttemptState = {
  mode: "practice" | "simulation";
  startedAt: number;
  activePracticeSeconds?: number;
  completedDurationSeconds?: number;
  deadlineAt: number | null;
  index: number;
  phase:
    | "ready"
    | "preview"
    | "audio"
    | "response"
    | "prep"
    | "speaking"
    | "writing"
    | "finished";
  phaseDeadline: number | null;
  consumed: string[];
  interrupted: boolean;
  serviceWaitMs?: number;
  flags: string[];
  drafts: Record<string, string>;
  answers: Record<string, number>;
  turns: Record<string, Turn[]>;
  recordings: Record<
    string,
    {
      url: string;
      transcript: string;
      status: "pending" | "ready" | "failed";
    }[]
  >;
  result?: AttemptResult;
  evaluation?: ExpressionEvaluation;
};
export type ExpressionEvaluation = {
  tasks: {
    id: string;
    cefr: string;
    criteria: {
      label: string;
      band: string;
      feedback: string;
      evidence: string;
    }[];
    summary: string;
  }[];
  audioAssessed: boolean;
};
export type AttemptResult = {
  score: number;
  total: number;
  unanswered: number;
  estimate: LevelEstimate;
  breakdown: Record<string, { correct: number; total: number }>;
  corrections: {
    id: string;
    answer: number;
    evidence: string;
    explanation: string;
    distractors: string[];
  }[];
};
export function markListening(
  c: Config,
  units: Unit[],
  state: AttemptState,
): AttemptResult {
  const items = units.flatMap((u) =>
    u.questions.map((q) => ({
      level: q.difficultyLevel ?? u.plan.level,
      correct: state.answers[q.id] === q.answer,
    })),
  );
  const breakdown: AttemptResult["breakdown"] = {};
  units.forEach((u) => {
    const row = breakdown[u.plan.type] ?? { correct: 0, total: 0 };
    row.total += u.questions.length;
    row.correct += u.questions.filter(
      (q) => state.answers[q.id] === q.answer,
    ).length;
    breakdown[u.plan.type] = row;
  });
  return {
    score: items.filter((i) => i.correct).length,
    total: items.length,
    unanswered: units
      .flatMap((u) => u.questions)
      .filter((q) => state.answers[q.id] === undefined).length,
    estimate: estimateComprehension(
      c.exam,
      "listening",
      items,
      c.scope === "full" &&
        !state.interrupted &&
        state.consumed.length === units.length,
    ),
    breakdown,
    corrections: units.flatMap((u) =>
      u.questions.map((q) => ({
        id: q.id,
        answer: q.answer,
        evidence: q.evidence,
        explanation: q.explanation,
        distractors: q.distractors,
      })),
    ),
  };
}
export function phaseFor(
  c: Config,
  u: Unit,
  mode: AttemptState["mode"],
  now: number,
) {
  const phase: AttemptState["phase"] =
    c.skill === "writing"
      ? "writing"
      : c.skill === "speaking"
        ? u.plan.prep
          ? "prep"
          : "speaking"
        : "ready";
  const seconds =
    phase === "prep"
      ? u.plan.prep
      : phase === "speaking"
        ? u.plan.seconds
        : phase === "writing"
          ? u.plan.seconds
          : 0;
  return {
    phase,
    phaseDeadline:
      mode === "simulation" && seconds ? now + seconds * 1000 : null,
  };
}
