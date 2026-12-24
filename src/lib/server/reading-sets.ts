// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { generate, turnDeadline, type Provider } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { DONE_KEY, checkSet, doneTexts, isSet, piecesIn, questionsOf, setExercise, setFeedback } from "@/lib/reading-set/progress";

import { writeReadingSet, type SetCall } from "@/lib/reading-set/write";
import { validateActivityExercise } from "@/lib/schedule/activity-content";
import { missionForPrompt } from "@/lib/schedule/format-contract";
import type { Activity } from "@/lib/schedule/planner";
import { readExercise, requireExercise } from "@/lib/schedule/read-exercise";
import { comprehensionFollowUp, type ThreadSource } from "@/lib/schedule/thread-context";
import { reportPreparation } from "./activity-job";
import { checkExerciseFitsActivity, saveGeneratedExercise } from "./activity-attempt-save";
import { recordMistakes } from "./mistakes";

const TOTAL_MS = 18 * 60_000, TURN_MS = 6 * 60_000;
export function readingSetCall(provider: Provider, onPhase?: (phase: Parameters<SetCall>[1]) => void | Promise<void>): SetCall {
  const total = turnDeadline(TOTAL_MS);
  return async (prompt, phase) => {
    await onPhase?.(phase);
    const checking = phase === "solving";
    return generate(provider, prompt, { feature: checking ? "reading-set-check" : "reading-set-writing", task: checking ? "atelier-check" : "atelier-writing", deadlines: [total, turnDeadline(TURN_MS)] });
  };
}

/** A long planned reading: seven texts on the day's theme, checked by two readers who never see the key. */
export async function generateReadingSet(input: {
  attempt: { id: string; requestId: string; scheduleId: string };
  activity: Activity;
  token: string;
  cast: string;
  /** What went wrong in the learner's last readings. */
  errors: ThreadSource["learnerErrors"];
  call: SetCall;
}) {
  const { attempt, activity } = input, brief = missionForPrompt(activity).brief!;
  const earlier = await db.scheduledActivityAttempt.findMany({ where: { format: "reading", generatedJson: { not: "" }, id: { not: attempt.id } }, orderBy: { createdAt: "desc" }, take: 10, select: { generatedJson: true, schemaVersion: true } });
  const avoid = earlier.flatMap((row) => { const read = readExercise(row); return read.status === "readable" && read.exercise.format === "reading" ? read.exercise.passages.map(({ title }) => title) : []; });
  const set = await writeReadingSet(
    {
      level: activity.cefrLevel || "B1",
      mission: JSON.stringify({ thème: brief.theme, sujet: brief.mission?.topic, document: brief.mission?.input, situation: brief.mission?.situation, objectif: activity.objective }),
      context: comprehensionFollowUp(input.errors),
      words: brief.targets.words.slice(0, 9),
      avoid: [...new Set(avoid)],
      cast: input.cast,
    },
    input.call,
    attempt.id,
  );
  const exercise = checkSet(validateActivityExercise(setExercise(set)));
  checkExerciseFitsActivity(activity, exercise);
  await reportPreparation(attempt.requestId, { stage: "saving" });
  await saveGeneratedExercise({ attemptId: attempt.id, claim: { leaseToken: input.token }, activity, exercise });
}

const openSet = async (id: string) => {
  const row = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } }), exercise = requireExercise(row);
  if (!isSet(exercise)) throw new Error("Cette activité se corrige en une fois.");
  return { row, exercise, responses: JSON.parse(row.responseJson) as Record<string, string> };
};

/**
 * Corrects one text, as soon as it is answered. Its mistakes are kept at once, so stopping there loses
 * nothing; its answers can't change any more. The last text ends the activity.
 */
export async function correctReadingText(id: string, passage: number, given: Record<string, string>, revision: number) {
  const { row, exercise, responses } = await openSet(id);
  if (row.status !== "in_progress") throw new Error("Cette pratique ne peut plus être modifiée.");
  const heard = exercise.format === "listening", questions = questionsOf(exercise.questions as { id: string; passage: number; options: string[] }[], passage), done = doneTexts(responses);
  if (!questions.length) throw new Error(heard ? "Audio inconnu." : "Texte inconnu.");
  if (done.includes(passage)) return;
  const answers = Object.fromEntries(questions.map((question) => [question.id, given[question.id]]));
  if (questions.some((question) => !question.options.includes(answers[question.id]))) throw new Error(`Répondez à toutes les questions de ce${heard ? "t audio" : " texte"} avant la correction.`);
  const next = { ...responses, ...answers, [DONE_KEY]: [...done, passage].join(",") };
  const own = new Set(questions.map((question) => question.id));
  const feedback = setFeedback(exercise, next);
  await db.$transaction(async (tx) => {
    const saved = await tx.scheduledActivityAttempt.updateMany({ where: { id, revision, status: "in_progress", leaseToken: null }, data: { responseJson: JSON.stringify(next), revision: { increment: 1 } } });
    if (!saved.count) throw new Error("Vos réponses ont changé dans un autre onglet. Rechargez cette pratique.");
    await recordMistakes(tx, { ...row, responseJson: JSON.stringify(next), feedbackJson: JSON.stringify({ ...feedback, answers: feedback.answers.filter(({ questionId }) => own.has(questionId)) }) });
  });
  if (done.length + 1 === piecesIn(exercise)) await finishReadingSet(id);
}

/** Ends a long reading, whole or not: only the texts that were read count. */
export async function finishReadingSet(id: string) {
  const { row, exercise, responses } = await openSet(id);
  if (row.feedbackJson) return;
  if (!doneTexts(responses).length) throw new Error(`Corrigez au moins un ${exercise.format === "listening" ? "audio" : "texte"} avant de terminer.`);
  const feedback = setFeedback(exercise, responses);
  await db.$transaction(async (tx) => {
    const claimed = await tx.scheduledActivityAttempt.updateMany({ where: { id, feedbackJson: "", status: "in_progress" }, data: { status: "completed", feedbackJson: JSON.stringify(feedback), completedAt: new Date() } });
    if (!claimed.count || !row.practiceSessionId) return;
    const sessionId = row.practiceSessionId;
    for (const { questionId, verdict } of feedback.answers)
      await tx.practiceAnswer.upsert({ where: { sessionId_questionId: { sessionId, questionId } }, update: {}, create: { sessionId, questionId, answer: -1, responseText: responses[questionId], correct: verdict === "correct" } });
    await tx.practiceSession.update({ where: { id: sessionId }, data: { status: "completed", completedAt: new Date(), score: feedback.answers.filter(({ verdict }) => verdict === "correct").length, questionCount: feedback.answers.length, metaJson: JSON.stringify(feedback) } });
  });
}
