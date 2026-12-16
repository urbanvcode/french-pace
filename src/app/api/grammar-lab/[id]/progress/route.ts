// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import {
  loadLabLesson,
  latestLabProgress,
  startLabSession,
} from "@/lib/grammar-lab/store";
import { jsonBody, failure } from "@/lib/http";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const record = await loadLabLesson(
      id,
      new URL(req.url).searchParams.get("revision") || undefined,
    );
    if (!record)
      return Response.json({ error: "Leçon introuvable." }, { status: 404 });
    const progress = await latestLabProgress(record.revisionId);
    return Response.json({
      sessionId: progress?.id,
      stepId: progress?.stepId || record.lesson.plan.steps[0].id,
      status: progress?.status || "active",
      answers: progress ? JSON.parse(progress.answersJson) : {},
    });
  } catch (error) {
    return failure(error);
  }
}
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = z
      .object({
        revisionId: z.string().min(1),
        sessionId: z.string().optional(),
        stepId: z.string().min(1),
        status: z.enum(["active", "completed"]).default("active"),
      })
      .parse(await jsonBody(req));
    const record = await loadLabLesson(id, body.revisionId);
    if (!record) throw new Error("Version introuvable.");
    if (!record.lesson.plan.steps.some((s) => s.id === body.stepId))
      throw new Error("Étape introuvable.");
    let session = body.sessionId
      ? await db.grammarLabSession.findFirst({
          where: {
            id: body.sessionId,
            revisionId: body.revisionId,
            mode: "guided",
          },
        })
      : await latestLabProgress(body.revisionId);
    if (body.sessionId && !session)
      throw new Error("Session étrangère à cette version.");
    session ??= await startLabSession(record, "guided");
    await db.grammarLabSession.update({
      where: { id: session.id },
      data: { stepId: body.stepId, status: body.status },
    });
    return Response.json({
      sessionId: session.id,
      stepId: body.stepId,
      status: body.status,
    });
  } catch (error) {
    return failure(error);
  }
}
