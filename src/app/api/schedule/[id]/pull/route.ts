// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { dateOrdinal, pullToToday } from "@/lib/schedule/planner";

/**
 * « Ajouter à aujourd’hui » from « À rattraper »: one missed activity moves from its past day into
 * today's session. No other day changes.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const b = z
      .object({ fromDate: z.string(), activityId: z.string(), today: z.string() })
      .parse(await jsonBody(req));
    if (b.fromDate >= b.today) throw new Error("Seules les activités passées peuvent être ajoutées à aujourd’hui.");
    const result = await db.$transaction(async (tx) => {
      const schedule = await tx.studySchedule.findUnique({ where: { id } });
      if (!schedule) throw new Error("Programme introuvable.");
      const from = await tx.scheduleDay.findFirst({ where: { scheduleId: id, dateKey: b.fromDate } });
      if (!from) throw new Error("Journée introuvable.");
      const to =
        (await tx.scheduleDay.findFirst({ where: { scheduleId: id, dateKey: b.today } })) ??
        (await tx.scheduleDay.create({
          data: {
            scheduleId: id,
            dateKey: b.today,
            weekNumber:
              Math.floor((dateOrdinal(b.today) - dateOrdinal(schedule.startDate)) / 7) + 1,
            dayLabel: "Séance ajoutée",
            themeLabel: "Rattrapage",
            totalMinutes: 0,
            activitiesJson: "[]",
            isRestDay: true,
          },
        }));
      const moved = pullToToday(from, to, b.activityId);
      await tx.scheduleDay.update({ where: { id: from.id }, data: moved.from });
      const day = await tx.scheduleDay.update({
        where: { id: to.id },
        data: { ...moved.to, completedAt: null },
      });
      if (b.today > schedule.endDate)
        await tx.studySchedule.update({ where: { id }, data: { endDate: b.today } });
      return day;
    });
    revalidatePath("/schedule");
    revalidatePath("/");
    return Response.json({ day: result });
  } catch (error) {
    return failure(error);
  }
}
