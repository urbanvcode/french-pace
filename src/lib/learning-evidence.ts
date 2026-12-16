// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Speaking kinds that are never learner practice (quarantined test rows). */
export const NON_PRACTICE_SPEAKING_KINDS = ["test_fixture"];

/** Exact signature of the row tests/speaking.test.ts used to persist into the live database. */
export function isPronunciationFixture(row: {
  kind: string;
  promptId: string | null;
  transcript: string;
  durationSec: number;
  score: number;
  feedbackJson: string;
}) {
  if (
    row.kind !== "pronunciation_test" ||
    row.promptId !== null ||
    row.transcript !== "C'est une exellente nouvelle pour l'avancement du" ||
    row.durationSec !== 4 ||
    row.score !== 82
  )
    return false;
  try {
    const f = JSON.parse(row.feedbackJson);
    return (
      Array.isArray(f.alignments) &&
      f.alignments.at(-1)?.word === "projet." &&
      f.alignments.at(-1)?.status === "missed"
    );
  } catch {
    return false;
  }
}

type VerdictReport = { summary: string; answers: Array<{ verdict: string }> };
export type ReportRevision = {
  version: "question-verdicts-v1";
  correct: number;
  total: number;
  partial: number;
  corrected: boolean;
  originalSummary?: string;
};

/** Counts in a summary must agree with the per-question verdicts; the original text is kept. */
export function verifiedActivityFeedback<T extends VerdictReport>(feedback: T) {
  const correct = feedback.answers.filter((a) => a.verdict === "correct").length;
  const partial = feedback.answers.filter((a) => a.verdict === "partial").length;
  const total = feedback.answers.length;
  const stated = feedback.summary.match(
    /\b(\d+)\s+(?:réponses?\s+correctes?\s+)?(?:sur|\/)\s*(\d+)\b/iu,
  );
  const mismatch = !!stated && (+stated[1] !== correct || +stated[2] !== total);
  const prior = (feedback as T & { reportRevision?: ReportRevision }).reportRevision;
  const originalSummary =
    prior?.version === "question-verdicts-v1" ? prior.originalSummary : undefined;
  const summary = mismatch
    ? feedback.summary.replace(stated![0], `${correct} réponses correctes sur ${total}`)
    : feedback.summary;
  const reportRevision: ReportRevision = {
    version: "question-verdicts-v1",
    correct,
    total,
    partial,
    corrected: mismatch || !!originalSummary,
    ...(mismatch || originalSummary
      ? { originalSummary: originalSummary || feedback.summary }
      : {}),
  };
  return { ...feedback, summary, reportRevision };
}
