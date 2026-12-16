// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
const querySchema = z.object({
  reference: z.string().min(1),
  family: z.enum(["reading", "competency"]),
});
async function examSet(reference: string, family: string) {
  const set = await db.practiceSession.findFirst({
    where:
      family === "reading"
        ? { reference, kind: "reading_exam_set" }
        : { id: reference, kind: "competency_exam_set" },
  });
  if (!set) throw new Error("Épreuve introuvable.");
  return set;
}
export async function GET(req: Request) {
  try {
    const b = querySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams),
    );
    const set = await examSet(b.reference, b.family);
    const skill = JSON.parse(set.metaJson || "{}").config?.skill || "reading";
    const attempts = await db.practiceSession.findMany({
      where: {
        reference: b.reference,
        kind:
          b.family === "reading"
            ? "reading_exam_attempt"
            : "competency_exam_attempt",
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return Response.json({
      attempts: attempts.map((a) => {
        const state = JSON.parse(a.metaJson || "{}");
        const score = state.result?.score ?? a.score,
          total = state.result?.total ?? a.questionCount;
        const units: { id: string }[] = JSON.parse(set.questionsJson);
        const remitted = units.filter((u) =>
          skill === "writing"
            ? !!state.drafts?.[u.id]?.trim()
            : state.recordings?.[u.id]?.some(
                (r: { status: string }) => r.status === "ready",
              ),
        ).length;
        return {
          id: a.id,
          date: a.createdAt.toISOString(),
          completedAt: a.completedAt?.toISOString(),
          status: a.status,
          mode: state.mode,
          seconds: a.durationSeconds,
          score: state.result?.score ?? a.score,
          total: state.result?.total ?? a.questionCount,
          marks:
            skill === "writing" || skill === "speaking"
              ? `${remitted}/${units.length} tâches remises`
              : `${score}/${total}`,
          cefr: state.result?.estimate?.cefr,
          nclc: state.result?.estimate?.nclc,
          estimateStatus: state.result?.estimate?.status,
        };
      }),
    });
  } catch (e) {
    return failure(e);
  }
}
export async function DELETE(req: Request) {
  try {
    const b = querySchema
      .extend({ attemptId: z.string().min(1) })
      .parse(await jsonBody(req));
    await examSet(b.reference, b.family);
    await db.$transaction(async (tx) => {
      const attempt = await tx.practiceSession.findFirst({
        where: {
          id: b.attemptId,
          reference: b.reference,
          kind:
            b.family === "reading"
              ? "reading_exam_attempt"
              : "competency_exam_attempt",
        },
      });
      if (!attempt) throw new Error("Tentative introuvable.");
      if (attempt.status !== "completed")
        throw new Error("Terminez cette tentative avant de la supprimer.");
      const meta = JSON.parse(attempt.metaJson || "{}");
      if (b.family === "reading" && typeof meta.quizAttemptId === "string")
        await tx.quizAttempt.deleteMany({
          where: { id: meta.quizAttemptId, lessonId: b.reference },
        });
      await tx.practiceSession.delete({ where: { id: attempt.id } });
    });
    return Response.json({ deleted: b.attemptId });
  } catch (e) {
    return failure(e);
  }
}
