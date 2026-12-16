// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";

import { failure, jsonBody } from "@/lib/http";

import { z } from "zod";

import { refreshStudyStreak } from "@/lib/schedule/streak";

import { activitiesFor, updateCompletion } from "@/lib/schedule/planner";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    const b = z
      .object({
        dateKey: z.string(),
        today: z.string().optional(),
        activityId: z.string().optional(),
        checked: z.boolean().optional(),
        completed: z.boolean().optional(),
        activitiesJson: z.string().max(200000).optional(),
        notesJson: z.string().max(50000).optional(),
      })
      .parse(await jsonBody(req));

    if (b.activityId && b.checked === undefined)
      throw new Error("État de l’activité manquant.");

    const updated = await db.$transaction(async (tx) => {
      const day = await tx.scheduleDay.findFirst({
        where: { scheduleId: id, dateKey: b.dateKey },
      });

      if (!day) throw new Error("Journée introuvable.");

      const data: {
        activitiesJson?: string;
        completed?: boolean;
        completedAt?: Date | null;
        notesJson?: string;
      } = {};

      if (b.activityId || b.completed !== undefined)
        Object.assign(data, updateCompletion(day, b));
      else if (b.activitiesJson !== undefined) {
        // Compatibility: old clients may change checks, never task contents or durations.

        const incoming = z
          .array(
            z.object({
              id: z.string().optional(),
              checked: z.boolean().optional(),
            }),
          )
          .parse(JSON.parse(b.activitiesJson));

        if (day.isRestDay)
          throw new Error("Une journée de repos ne peut pas être validée.");

        const activities = activitiesFor(day).map((a, i) => ({
          ...a,
          checked: !!(incoming.find((item) => item.id === a.id) ?? incoming[i])
            ?.checked,
          checkedAt: (incoming.find((item) => item.id === a.id) ?? incoming[i])?.checked
            ? (a.checkedAt || new Date().toISOString())
            : undefined,
        }));

        data.activitiesJson = JSON.stringify(activities);

        data.completed =
          activities.length > 0 && activities.every((a) => a.checked);
      }

      if (data.completed !== undefined)
        data.completedAt = data.completed
          ? (day.completedAt ?? new Date())
          : null;

      if (b.notesJson !== undefined) {
        z.object({ text: z.string().max(45000) }).parse(
          JSON.parse(b.notesJson),
        );
        data.notesJson = b.notesJson;
      }

      await tx.studySchedule.update({
        where: { id },
        data: { updatedAt: new Date() },
      });

      return tx.scheduleDay.update({ where: { id: day.id }, data });
    });

    const streak =
      b.activityId ||
      b.completed !== undefined ||
      b.activitiesJson !== undefined
        ? await refreshStudyStreak(b.today)
        : null;

    // Refresh the server-rendered dashboard when returning from Planifier.
    revalidatePath("/");

    return Response.json({ day: updated, streak });
  } catch (e) {
    return failure(e);
  }
}
