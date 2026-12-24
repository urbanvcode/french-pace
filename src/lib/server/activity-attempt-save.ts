// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { moveKey } from "@/lib/atelier/engine";
import {
  validateActivityExercise,
  type ActivityExercise,
} from "@/lib/schedule/activity-content";
import { EXERCISE_SCHEMA_VERSION } from "@/lib/schedule/read-exercise";
import { activitiesFor, type Activity } from "@/lib/schedule/planner";
import { validateSpeakingExercise } from "@/lib/schedule/speaking-content";
import { validateBriefExercise } from "@/lib/schedule/thread-context";
import { activityWritingTask, writingTaskSpec } from "@/lib/schedule/writing-task";
import { composeWritingInstructions } from "@/lib/writing/documents";

/**
 * What every generated activity goes through before it is saved, whichever path wrote it: the
 * old loop and the recipes. So a new engine can't ship something the old one would have refused,
 * and it writes the same side records.
 */

/** What the practice session keeps of an exercise: its questions and how many points it has. */
export function sessionQuestions(exercise: Exclude<ActivityExercise, { format: "writing" }>) {
  const questions =
    exercise.format === "speaking"
      ? exercise.turns
      : exercise.format === "atelier"
        ? [...exercise.play.steps, ...exercise.use.steps].flatMap((step) => step.moves.map((move, index) => ({ id: moveKey(step.id, index), question: move.ask })))
        : exercise.questions;
  return { questionsJson: JSON.stringify(questions), questionCount: exercise.format === "speaking" ? questions.length * 2 : questions.length };
}

/** Whether this exercise is the one the activity asked for. Throws what the old path throws. */
export function checkExerciseFitsActivity(activity: Activity, exercise: ActivityExercise) {
  validateBriefExercise(activity, exercise);
  if ((activity.skill === "speaking") !== (exercise.format === "speaking")) throw new Error("Cette mission orale exige le format speaking.");
  if (exercise.format === "speaking") validateSpeakingExercise(exercise, activity);
  if (activity.customTopic !== undefined && !exercise.activityMission)
    throw new Error("editorialQuality : fournissez activityMission, une mission concrète en français liée au contenu final, ainsi qu’un titre français original.");
  if (
    activity.requestedFormat &&
    exercise.format !== activity.requestedFormat
  )
    throw new Error(
      `Le format demandé est ${activity.requestedFormat}. Respectez ce choix.`,
    );
  if (activity.skill === "writing") {
    const task = writingTaskSpec(activityWritingTask(activity));
    if (exercise.format !== "writing")
      throw new Error(`missionFit : cette activité est une production écrite (${task.examLabel} · ${task.label}). Utilisez le format writing.`);
    const received = !task.documents && exercise.documents.length === 1 && !!exercise.documents[0].received;
    if (exercise.documents.length !== task.documents && !received)
      throw new Error(
        task.documents
          ? `missionFit : ${task.label} exige exactement ${task.documents} document${task.documents > 1 ? "s" : ""} dans documents, séparé${task.documents > 1 ? "s" : ""} de la consigne. Ne les recopiez pas dans instructions.`
          : `missionFit : ${task.label} n’a aucun document à lire. Laissez documents vide et gardez toute la situation dans instructions.`,
      );
  }
  if (activity.skill === "reading" && exercise.format !== "reading")
    throw new Error(
      "Cette mission de lecture exige un texte ou deux textes selon le choix demandé, avec un quiz de compréhension.",
    );
  if (activity.skill !== "reading" && exercise.format === "reading")
    throw new Error("Ce quiz de lecture ne correspond pas à la mission.");
  if (
    (activity.skill === "listening") !==
    (exercise.format === "listening")
  )
    throw new Error(
      "Cette mission d’écoute exige le format listening et un document sonore adapté à son objectif.",
    );
  if (
    exercise.format === "listening" &&
    activity.listeningType &&
    exercise.listeningType !== activity.listeningType
  )
    throw new Error(
      `Le type d’écoute demandé est ${activity.listeningType}. Respectez ce choix.`,
    );
}

/** The writing prompt behind a writing exercise. An écrit activity keeps its
 * exam format so correction and AI help follow that task's rubric. */
export function writingPromptData(
  exercise: Extract<ReturnType<typeof validateActivityExercise>, { format: "writing" }>,
  activity: Activity,
) {
  const task =
    activity.skill === "writing" ? writingTaskSpec(activityWritingTask(activity)) : null;
  return {
    title: exercise.title,
    instructions: composeWritingInstructions(exercise.instructions, exercise.documents),
    englishInstructions: exercise.instructionsEnglish || null,
    promptType: task ? task.id : "scheduled_activity",
    examType: task ? task.exam : "general",
    minWords: task?.bounds.min ?? null,
    maxWords: task?.bounds.max ?? null,
    suggestedWords: exercise.suggestedWords,
    targetCefr: activity.cefrLevel || "B1",
    generated: false,
  };
}

/**
 * Saves a finished exercise on its attempt with its side record, all or nothing. `claim` says
 * which state of the attempt may still be saved over, so a run that lost it writes nothing. A
 * custom activity takes its title and mission from the exercise, on the attempt and in the plan.
 */
export async function saveGeneratedExercise({
  attemptId,
  claim,
  activity,
  exercise,
}: {
  attemptId: string;
  claim: { leaseToken: string } | { status: string };
  /** The activity as it was generated. */
  activity: Activity;
  exercise: ActivityExercise;
}) {
  const presentedActivity: Activity = activity.customTopic !== undefined
    ? { ...activity, title: exercise.title, objective: exercise.activityMission! }
    : activity;
  await db.$transaction(async (tx) => {
    const claimed = await tx.scheduledActivityAttempt.updateMany({
      where: { id: attemptId, ...claim },
      data: {
        generatedJson: JSON.stringify(exercise),
        schemaVersion: EXERCISE_SCHEMA_VERSION,
        activityJson: JSON.stringify(presentedActivity),
        format: exercise.format,
        status: "in_progress",
        leaseToken: null,
        leaseUntil: null,
      },
    });
    if (!claimed.count) throw new Error("La préparation a été interrompue.");
    const attempt = await tx.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    if (activity.customTopic !== undefined) {
      const days = await tx.scheduleDay.findMany({ where: { scheduleId: attempt.scheduleId } });
      const day = days.find((row) => activitiesFor(row).some((item) => item.id === activity.id));
      if (day) {
        const items = activitiesFor(day).map((item) => item.id === activity.id
          ? { ...item, title: exercise.title, objective: exercise.activityMission! }
          : item);
        await tx.scheduleDay.update({ where: { id: day.id }, data: { activitiesJson: JSON.stringify(items) } });
      }
    }
    if (exercise.format === "writing") {
      const writing = await tx.writingPrompt.create({
        data: writingPromptData(exercise, presentedActivity),
      });
      await tx.scheduledActivityAttempt.update({
        where: { id: attemptId },
        data: { writingPromptId: writing.id },
      });
    } else {
      const session = await tx.practiceSession.create({
        data: {
          kind: "scheduled_activity",
          reference: attemptId,
          status: "in_progress",
          ...sessionQuestions(exercise),
        },
      });
      await tx.scheduledActivityAttempt.update({
        where: { id: attemptId },
        data: { practiceSessionId: session.id },
      });
    }
  });
}
