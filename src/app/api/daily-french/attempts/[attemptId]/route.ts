// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";

export async function PATCH(request: Request, { params }: { params: Promise<{ attemptId: string }> }) {
  try {
    const { attemptId } = await params;
    const body = z.object({
      answers: z.record(z.string(), z.number().int().min(0).max(2)),
      currentTurn: z.number().int().min(0).max(10),
      completed: z.boolean().default(false),
    }).parse(await jsonBody(request));
    const attempt = await db.dailyConversationAttempt.findUnique({ where: { id: attemptId }, include: { conversation: true } });
    if (!attempt) return Response.json({ error: "Cette tentative est introuvable." }, { status: 404 });
    const total = JSON.parse(attempt.conversation.conversationJson).turns.length;
    if (body.currentTurn >= total) throw new Error("Cette étape n'existe pas dans la conversation.");
    if (body.completed && Object.keys(body.answers).length !== total) throw new Error("Terminez chaque réponse avant de valider la conversation.");
    const updated = await db.dailyConversationAttempt.update({
      where: { id: attemptId },
      data: { answersJson: JSON.stringify(body.answers), currentTurn: body.currentTurn, completedAt: body.completed ? attempt.completedAt ?? new Date() : null },
    });
    return Response.json({ id: updated.id, answers: body.answers, currentTurn: updated.currentTurn, completedAt: updated.completedAt });
  } catch (error) {
    return failure(error);
  }
}
