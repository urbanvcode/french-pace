// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ storyId: string }> },
) {
  try {
    const { storyId } = await params;
    const body = z.object({
      completed: z.boolean().optional(),
      answers: z.record(z.string(), z.number().int().min(0).max(3)).optional(),
      quizScore: z.number().int().min(0).max(6).nullable().optional(),
      quizTotal: z.number().int().min(0).max(6).nullable().optional(),
    }).parse(await jsonBody(request));
    const story = await db.newsStory.findUnique({ where: { id: storyId }, select: { id: true } });
    if (!story) return Response.json({ error: "Cette actualité n’est plus disponible." }, { status: 404 });
    const now = new Date();
    const progress = await db.newsProgress.upsert({
      where: { storyId },
      create: {
        storyId,
        lastOpenedAt: now,
        completedAt: body.completed ? now : null,
        answersJson: JSON.stringify(body.answers || {}),
        quizScore: body.quizScore,
        quizTotal: body.quizTotal,
      },
      update: {
        lastOpenedAt: now,
        ...(body.completed ? { completedAt: now } : {}),
        ...(body.answers ? { answersJson: JSON.stringify(body.answers) } : {}),
        ...(body.quizScore !== undefined ? { quizScore: body.quizScore } : {}),
        ...(body.quizTotal !== undefined ? { quizTotal: body.quizTotal } : {}),
      },
    });
    return Response.json(progress);
  } catch (error) {
    return failure(error);
  }
}
