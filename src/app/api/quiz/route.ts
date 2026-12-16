// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { lessonQuizResults } from "@/lib/server/lesson-quiz-results";

/**
 * Writes an attempt once for a given `requestId`. The caller sends the same one again when a reply
 * was lost, and the database's own key settles it: the second write fails as already there, so two at
 * the same moment can't both be saved, and the first attempt is what comes back. With no `requestId`
 * the attempt is saved as it always was. An id that belongs to another lesson is refused.
 */
async function writeAttempt(
  data: { lessonId: string; answersJson: string; score: number; total: number },
  requestId: string | undefined,
) {
  if (!requestId) return { attempt: await db.quizAttempt.create({ data }), repeated: false };
  try {
    return { attempt: await db.quizAttempt.create({ data: { ...data, id: requestId } }), repeated: false };
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === "P2002")) throw error;
    const existing = await db.quizAttempt.findUnique({ where: { id: requestId } });
    if (!existing || existing.lessonId !== data.lessonId) throw new Error("Cet enregistrement ne correspond pas à ce quiz.");
    return { attempt: existing, repeated: true };
  }
}

/** The results of a finished attempt, so a page opened again shows them as they were. */
export async function GET(req: Request) {
  try {
    const attemptId = new URL(req.url).searchParams.get("attemptId");
    if (!attemptId) throw new Error("Cette tentative est introuvable.");
    const results = await lessonQuizResults(attemptId);
    if (!results) return Response.json({ error: "Cette tentative est introuvable." }, { status: 404 });
    return Response.json({ results });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  try {
    const b = z
      .object({
        lessonId: z.string(),
        answers: z.record(z.string(), z.enum(["A", "B", "C", "D"])),
        questionId: z.string().optional(),
        sessionId: z.string().optional(),
        interrupted: z.boolean().optional(),
        /** One per try at finishing, sent again unchanged when a reply was lost. */
        requestId: z.string().regex(/^[\w.-]{8,80}$/u).optional(),
        elapsedSeconds: z.number().int().nonnegative().optional(),
      })
      .parse(await jsonBody(req));
    let qs;
    if (b.sessionId) {
      const session = await db.practiceSession.findFirst({
        where: { id: b.sessionId, kind: "lesson_quiz", reference: b.lessonId },
        select: { questionsJson: true },
      });
      if (!session) throw new Error("Cette nouvelle série de questions est introuvable.");
      qs = JSON.parse(session.questionsJson) as Array<{
        id: string; questionFrench: string; optionA: string; optionB: string; optionC: string; optionD: string;
        correctOption: string; targetSkill: string; cefrLevel: string; explanation: string; distractorNotes: string;
      }>;
    } else {
      qs = await db.quizQuestion.findMany({ where: { lessonId: b.lessonId } });
    }
    if (b.questionId) {
      const question = qs.find((item) => item.id === b.questionId);
      if (!question || !b.answers[question.id])
        throw new Error("Choose an answer first.");
      return Response.json({ question });
    }
    if (b.interrupted) {
      const questionIds = new Set(qs.map((question) => question.id));
      const answerEntries = Object.entries(b.answers).filter(([questionId]) => questionIds.has(questionId));
      if (!qs.length || answerEntries.length !== Object.keys(b.answers).length)
        throw new Error("Les réponses de cette tentative ne correspondent pas aux questions.");
      const savedAnswers = Object.fromEntries(answerEntries);
      const score = qs.filter((question) => savedAnswers[question.id] === question.correctOption).length;
      const { attempt, repeated } = await writeAttempt(
        {
          lessonId: b.lessonId,
          answersJson: JSON.stringify({
            answers: savedAnswers,
            questions: qs,
            interrupted: true,
            elapsedSeconds: b.elapsedSeconds ?? null,
          }),
          score,
          total: qs.length,
        },
        b.requestId,
      );
      if (b.sessionId && !repeated) {
        await db.practiceSession.update({
          where: { id: b.sessionId },
          data: { status: "interrupted", durationSeconds: b.elapsedSeconds ?? null },
        });
      }
      return Response.json({ attempt, score: attempt.score, total: attempt.total, interrupted: true });
    }
    if (
      !qs.length ||
      qs.some((q) => !b.answers[q.id]) ||
      Object.keys(b.answers).length !== qs.length
    )
      throw new Error("Answer every question before checking.");
    const score = qs.filter((q) => q.correctOption === b.answers[q.id]).length;
    const { attempt, repeated } = await writeAttempt(
      {
        lessonId: b.lessonId,
        answersJson: JSON.stringify(b.sessionId ? { answers: b.answers, questions: qs } : b.answers),
        score,
        total: qs.length,
      },
      b.requestId,
    );
    if (b.sessionId && !repeated) {
      await db.practiceSession.update({
        where: { id: b.sessionId },
        data: { status: "completed", score, completedAt: new Date() },
      });
    }
    // The shared results need the review and the keys, and only a finished attempt may have them.
    const results = await lessonQuizResults(attempt.id).catch(() => null);
    return Response.json({ score: attempt.score, total: attempt.total, questions: qs, attempt, results });
  } catch (e) {
    return failure(e);
  }
}
