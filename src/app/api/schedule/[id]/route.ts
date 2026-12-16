// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { z } from "zod";
import { refreshStudyStreak } from "@/lib/schedule/streak";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const schedule = await db.studySchedule.findUnique({
      where: { id },
      include: { days: { orderBy: { dateKey: "asc" } } },
    });
    if (!schedule) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json(schedule);
  } catch (e) {
    return failure(e);
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await db.studySchedule.delete({ where: { id } });
    await refreshStudyStreak();
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const b = z
      .object({
        title: z.string().trim().max(200).optional(),
        active: z.boolean().optional(),
        hoursPerDay: z.number().positive().max(12).optional(),
        /** Open-ended practice: the programme keeps adding weeks until it is switched off. */
        openEnded: z.boolean().optional(),
      })
      .parse(await jsonBody(req));

    const updateData: Record<string, unknown> = {};
    if (b.title !== undefined) updateData.title = b.title;
    if (b.active !== undefined) updateData.active = b.active;
    if (b.hoursPerDay !== undefined) updateData.hoursPerDay = b.hoursPerDay;
    if (b.openEnded !== undefined) {
      const current = await db.studySchedule.findUnique({ where: { id }, select: { profileJson: true } });
      if (!current) return Response.json({ error: "Programme introuvable." }, { status: 404 });
      let profile: Record<string, unknown> = {};
      try {
        profile = JSON.parse(current.profileJson || "{}") ?? {};
      } catch {
        /* An unreadable profile starts again from its answers. */
      }
      updateData.profileJson = JSON.stringify({ ...profile, openEnded: b.openEnded });
    }

    if (b.active === true) {
      await db.studySchedule.updateMany({
        where: { id: { not: id }, active: true },
        data: { active: false },
      });
    }

    const schedule = await db.studySchedule.update({
      where: { id },
      data: updateData,
    });
    return Response.json(schedule);
  } catch (e) {
    return failure(e);
  }
}
