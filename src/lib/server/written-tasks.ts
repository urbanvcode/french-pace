// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { turnDeadline } from "@/lib/ai/client";
import { classifyGenerationError } from "@/lib/ai/telemetry";
import { db } from "@/lib/db";
import { validateActivityExercise } from "@/lib/schedule/activity-content";
import { missionForPrompt } from "@/lib/schedule/format-contract";
import type { Activity } from "@/lib/schedule/planner";
import { readExercise } from "@/lib/schedule/read-exercise";
import { activityWritingTask, writingTaskSpec } from "@/lib/schedule/writing-task";
import { modelTextPrompt, readModelText, writeWrittenTask, type WrittenTask } from "@/lib/spoken-script/writing";
import { reportPreparation } from "./activity-job";
import { checkExerciseFitsActivity, saveGeneratedExercise } from "./activity-attempt-save";
import { writeScript } from "./script-writer";

const TOTAL_MS = 6 * 60_000, TURN_MS = 4 * 60_000;

/** A writing task made from what people really write. False when it couldn't be had: the earlier way then makes it. */
export async function generateWrittenTask(input: { attempt: { id: string; requestId: string }; activity: Activity; token: string; context: string; call?: (prompt: string) => Promise<string> }): Promise<boolean> {
  const { attempt, activity } = input, brief = activity.brief ? missionForPrompt(activity).brief : undefined, spec = writingTaskSpec(activityWritingTask(activity)), total = turnDeadline(TOTAL_MS);
  const earlier = await db.scheduledActivityAttempt.findMany({ where: { format: "writing", generatedJson: { not: "" }, id: { not: attempt.id } }, orderBy: { createdAt: "desc" }, take: 8, select: { generatedJson: true, schemaVersion: true } });
  const avoid = earlier.flatMap((row) => { const read = readExercise(row); return read.status === "readable" && read.exercise.format === "writing" ? [`${read.exercise.title} : ${read.exercise.instructions}`.slice(0, 180)] : []; });
  let written: WrittenTask | null = null;
  try {
    written = await writeWrittenTask(
      {
        level: activity.cefrLevel || "B1",
        task: { label: `${spec.examLabel}, ${spec.label}`, genre: spec.genre, documents: spec.documents },
        bounds: spec.bounds,
        day: brief ? { theme: brief.theme, topic: brief.mission?.topic, situation: [brief.mission?.situation, brief.mission?.task].filter(Boolean).join(" ") } : { theme: activity.customTopic || activity.title, about: activity.objective },
        context: input.context,
        words: brief?.targets.words ?? [],
        avoid: [...new Set(avoid)],
      },
      input.call ?? ((prompt) => writeScript("writing", prompt, { deadlines: [total, turnDeadline(TURN_MS)] })),
    );
  } catch (error) {
    if (classifyGenerationError(error) === "cancelled") throw error;
  }
  if (!written) return false;
  const { received, documents, ...rest } = written;
  const exercise = validateActivityExercise({ format: "writing", ...rest, documents: received && !spec.documents ? [{ title: `Message ${/^[aeiouyhàâéèêëîïôöûü]/iu.test(received.from) ? "d’" : "de "}${received.from}`, text: received.text, received: true }] : documents, suggestedWords: spec.bounds.suggested });
  checkExerciseFitsActivity(activity, exercise);
  await reportPreparation(attempt.requestId, { stage: "saving" });
  await saveGeneratedExercise({ attemptId: attempt.id, claim: { leaseToken: input.token }, activity, exercise });
  return true;
}

/** The model answer's own text, or null: its aid then writes it whole, as before. */
export async function modelText(input: Parameters<typeof modelTextPrompt>[0]): Promise<string | null> {
  try { return readModelText(await writeScript("writing", modelTextPrompt(input), {})); } catch (error) {
    if (classifyGenerationError(error) === "cancelled") throw error;
    return null;
  }
}
