// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { onDemandSchema } from "@/lib/schedule/on-demand";
import { activitiesFor } from "@/lib/schedule/planner";
import { addOnDemandActivity } from "@/lib/server/on-demand-activity";
import { z } from "zod";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const input = onDemandSchema.parse(await jsonBody(request));
    const { scheduleId, activityId } = await addOnDemandActivity(input);
    return Response.json({ scheduleId, activityId });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const input = z
      .object({ scheduleId: z.string().min(1), activityId: z.string().min(1) })
      .parse(await jsonBody(request));
    await db.$transaction(async (tx) => {
      const schedule = await tx.studySchedule.findUniqueOrThrow({
        where: { id: input.scheduleId },
      });
      if (schedule.track !== "on_demand")
        throw new Error(
          "Seules les activités créées à la demande peuvent être supprimées ici.",
        );
      const days = await tx.scheduleDay.findMany({
        where: { scheduleId: input.scheduleId },
      });
      const day = days.find((item) =>
        activitiesFor(item).some(
          (activity) => activity.id === input.activityId,
        ),
      );
      if (!day) return; // A retry after a successful deletion is harmless.
      const attempts = await tx.scheduledActivityAttempt.findMany({
        where: input,
      });
      if (
        attempts.some((attempt) =>
          ["generating", "evaluating"].includes(attempt.status),
        )
      )
        throw new Error(
          "Attendez la fin de la génération ou de la correction avant de supprimer l’activité.",
        );
      await tx.scheduledActivityAttempt.deleteMany({ where: input });
      await tx.writingPrompt.deleteMany({ where: { id: { in: attempts.map((attempt) => `atelier-${attempt.id}`) } } });
      for (const attempt of attempts) {
        if (attempt.writingPromptId)
          await tx.writingPrompt.delete({
            where: { id: attempt.writingPromptId },
          });
        if (attempt.practiceSessionId)
          await tx.practiceSession.delete({
            where: { id: attempt.practiceSessionId },
          });
      }
      const remaining = activitiesFor(day).filter(
        (activity) => activity.id !== input.activityId,
      );
      if (!remaining.length)
        await tx.scheduleDay.delete({ where: { id: day.id } });
      else
        await tx.scheduleDay.update({
          where: { id: day.id },
          data: {
            activitiesJson: JSON.stringify(remaining),
            totalMinutes: remaining.reduce(
              (sum, activity) => sum + activity.minutes,
              0,
            ),
            completed: remaining.every((activity) => activity.checked),
          },
        });
    });
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
