// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure } from "@/lib/http";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const conversation = await db.dailyConversation.findUnique({ where: { id } });
    if (!conversation) return Response.json({ error: "Conversation introuvable." }, { status: 404 });
    const attempt = await db.dailyConversationAttempt.create({ data: { conversationId: id } });
    return Response.json({ id: attempt.id, answers: {}, currentTurn: 0, completedAt: null });
  } catch (error) {
    return failure(error);
  }
}
