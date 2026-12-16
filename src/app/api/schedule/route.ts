// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { failure } from "@/lib/http";

export async function GET() {
  try {
    const schedules = await db.studySchedule.findMany({
      where: { track: { not: "on_demand" } },
      orderBy: { createdAt: "desc" },
      include: {
        days: {
          select: { id: true, dateKey: true, completed: true, totalMinutes: true, isRestDay: true },
        },
      },
    });

    const result = schedules.map((s) => ({
      id: s.id,
      title: s.title,
      track: s.track,
      currentLevel: s.currentLevel,
      targetLevel: s.targetLevel,
      hoursPerDay: s.hoursPerDay,
      startDate: s.startDate,
      endDate: s.endDate,
      examType: s.examType,
      active: s.active,
      createdAt: s.createdAt.toISOString(),
      totalDays: s.days.length,
      studyDays: s.days.filter((d) => !d.isRestDay).length,
      completedDays: s.days.filter((d) => d.completed && !d.isRestDay).length,
    }));

    return Response.json({ schedules: result });
  } catch (e) {
    return failure(e);
  }
}
