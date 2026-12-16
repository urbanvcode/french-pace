// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import {
  loadLabLesson,
  latestLabProgress,
  startLabSession,
} from "@/lib/grammar-lab/store";
import {
  gradeLabCheck,
  labCheckSchema,
  publicLabCheck,
} from "@/lib/grammar-lab/schema";
import { jsonBody, failure } from "@/lib/http";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const url = new URL(req.url);
    const sessionId = url.searchParams.get("session");
    if (sessionId) {
      const session = await db.grammarLabSession.findFirst({
        where: { id: sessionId, revision: { lessonId: id } },
      });
      if (!session) throw new Error("Session introuvable.");
      return Response.json({
        sessionId: session.id,
        revisionId: session.revisionId,
        checks: labCheckSchema
          .array()
          .parse(JSON.parse(session.checksJson))
          .map(publicLabCheck),
        answers: JSON.parse(session.answersJson),
        status: session.status,
      });
    }
    const record = await loadLabLesson(
      id,
      url.searchParams.get("revision") || undefined,
    );
    if (!record) throw new Error("Version introuvable.");
    const sessions = await db.grammarLabSession.findMany({
      where: { revisionId: record.revisionId, mode: "practice" },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        createdAt: true,
        status: true,
        answersJson: true,
        checksJson: true,
      },
    });
    return Response.json({
      sessions: sessions.map((s) => ({
        id: s.id,
        createdAt: s.createdAt,
        status: s.status,
        total: JSON.parse(s.checksJson).length,
        answered: Object.keys(JSON.parse(s.answersJson)).length,
      })),
    });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = z
      .object({
        revisionId: z.string().min(1),
        sessionId: z.string().optional(),
        checkId: z.string().min(1),
        action: z.enum(["answer", "reveal"]).default("answer"),
        answer: z.string().max(2000).optional(),
        choice: z.number().int().optional(),
        pairs: z
          .array(
            z.object({
              left: z.string().max(1500),
              right: z.string().max(1500),
            }),
          )
          .max(6)
          .optional(),
        order: z.array(z.number().int().min(0).max(23)).max(24).optional(),
      })
      .parse(await jsonBody(req));
    const record = await loadLabLesson(id, body.revisionId);
    if (!record) throw new Error("Version introuvable.");
    let session = body.sessionId
      ? await db.grammarLabSession.findFirst({
          where: { id: body.sessionId, revisionId: body.revisionId },
        })
      : await latestLabProgress(body.revisionId);
    if (body.sessionId && !session)
      throw new Error("Session étrangère à cette version.");
    session ??= await startLabSession(record, "guided");
    const checks = labCheckSchema.array().parse(JSON.parse(session.checksJson));
    const check = checks.find((c) => c.id === body.checkId);
    if (!check) throw new Error("Question introuvable dans cette session.");
    if (
      body.action === "answer" &&
      check.kind === "order" &&
      body.order &&
      (body.order.length !== check.tokens.length ||
        new Set(body.order).size !== check.tokens.length ||
        body.order.some((i) => i >= check.tokens.length) ||
        body.order.map((i) => publicLabCheck(check).tokens[i]).join(" ") !==
          body.answer)
    )
      throw new Error(
        "Les mots choisis ne correspondent pas à la réponse envoyée.",
      );
    const result =
      body.action === "reveal"
        ? {
            correct: false,
            explanation: check.explanation,
            expectedAnswer:
              check.kind === "choice"
                ? check.options[check.correctIndex!].text
                : check.kind === "matching"
                  ? check.pairs.map((p) => `${p.left} → ${p.right}`).join(" ; ")
                  : check.expectedAnswer,
            completed: check.completed,
            acceptedAnswers: check.acceptedAnswers,
          }
        : gradeLabCheck(check, body);
    const answer = await db.$transaction(async (tx) => {
      const saved = await tx.grammarLabSession.findUniqueOrThrow({
        where: { id: session.id },
      });
      const answers = JSON.parse(saved.answersJson) as Record<
        string,
        Record<string, unknown>
      >;
      const old = answers[check.id];
      const revealed = body.action === "reveal" || old?.revealed === true;
      const feedback = {
        ...result,
        firstCorrect: old?.firstCorrect ?? (result.correct && !revealed),
        revealed,
        attempts:
          Number(old?.attempts || 0) + (body.action === "answer" ? 1 : 0),
        answer: body.answer ?? old?.answer,
        choice: body.choice ?? old?.choice,
        pairs: body.pairs ?? old?.pairs,
        order: body.order ?? old?.order,
        updatedAt: new Date().toISOString(),
      };
      answers[check.id] = feedback;
      await tx.grammarLabSession.update({
        where: { id: session.id },
        data: {
          answersJson: JSON.stringify(answers),
          ...(session.mode === "practice" &&
          Object.keys(answers).length === checks.length
            ? { status: "completed" }
            : {}),
        },
      });
      return feedback;
    });
    return Response.json({
      sessionId: session.id,
      checkId: check.id,
      ...answer,
    });
  } catch (error) {
    return failure(error);
  }
}
