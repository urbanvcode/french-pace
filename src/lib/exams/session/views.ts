// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// What a session reply carries to the browser. Nothing else in the engine builds a reply, so this is
// the one place to check that answer keys stay on the server until the attempt ends.
//
// Two things let a key out early, both only in practice, both only for a question the learner has
// already answered: the listening exam's `practiceCorrections` and the reading exam's `correct`.
// A simulation gets no key at all until it ends.
import { publicUnits, type Config, type Unit } from "@/lib/competency-exam";
import type { ExamUnit } from "@/lib/reading-exam";
import type { AttemptMeta, AttemptState, ExamAnswers } from "./state";

export function competencyView(
  c: Config,
  units: Unit[],
  sessionId: string,
  state: AttemptState,
  now: number,
) {
  return {
    sessionId,
    state,
    serverNow: now,
    review: state.phase === "finished" ? publicUnits(units, true) : undefined,
    practiceCorrections:
      c.skill === "listening" &&
      state.mode === "practice" &&
      state.phase !== "finished"
        ? units.flatMap((unit, index) =>
            index < state.index ||
            (index === state.index && state.phase === "response")
              ? unit.questions
                  .filter(
                    (question) => state.answers[question.id] !== undefined,
                  )
                  .map((question) => ({
                    id: question.id,
                    answer: question.answer,
                    evidence: question.evidence,
                    explanation: question.explanation,
                    distractors: question.distractors,
                  }))
              : [],
          )
        : undefined,
  };
}

export function readingView(
  units: ExamUnit[],
  sessionId: string,
  meta: AttemptMeta,
  answers: ExamAnswers,
  ended: boolean,
  result: AttemptMeta["result"] | null,
  questionToCorrect: string | undefined,
  now: number,
) {
  const question = questionToCorrect
    ? units
        .flatMap((u) => u.questions)
        .find((q) => q.id === questionToCorrect)
    : undefined;
  const correction =
    question && meta.mode === "practice" && (ended || answers[question.id])
      ? question
      : undefined;
  return {
    sessionId,
    meta,
    answers,
    serverNow: now,
    result: ended ? result : null,
    correction: correction
      ? {
          id: correction.id,
          correctOption: correction.correctOption,
          explanation: correction.explanation,
          distractorNotes: correction.distractorNotes,
          evidence: correction.evidence,
        }
      : undefined,
  };
}
