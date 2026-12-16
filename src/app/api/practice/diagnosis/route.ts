// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { providers } from "@/lib/ai/client";
import { withAIQueue } from "@/lib/ai/request-queue";
import { db } from "@/lib/db";
import { jsonBody, failure } from "@/lib/http";
import { AnalysisUnavailable } from "@/lib/server/answer-analysis";
import {
  AnalysisOffError,
  explainQuizResponse,
  readAttemptAnalysis,
  startAttemptAnalysis,
  stopAttemptAnalysis,
} from "@/lib/server/quiz-diagnosis";
import { quizRevision, readQuizMeta } from "@/lib/quiz-attempts";
import { gradeInteractiveAnswer } from "@/lib/interactive-practice";
import {
  repairExplicitTransformation,
  repairConversationDuplicates,
} from "@/lib/practice-presentation";
import { STUDIO_LESSONS } from "@/lib/grammar-lab/studio-fixtures";
import { studioQuizSnapshot } from "@/lib/grammar-lab/studio-practice";
import type { PracticeQuestion } from "@/lib/grammar";
import type { QuizDiagnosisContext } from "@/lib/quiz-diagnosis";
import {
  studioDiagnosisContext,
  flagStudioReview,
} from "@/lib/grammar-lab/studio-exercises";

export const maxDuration = 240;
const requestSchema = z.object({
  labSession: z.boolean().optional(),
  sessionId: z.string().min(1).max(180),
  questionId: z.string().min(1).max(80),
  attemptId: z.string().max(100).optional(),
  questionRevision: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  answer: z.number().int().min(0).max(3).optional(),
  responseText: z.string().max(2000).optional(),
  provider: z
    .enum(providers)
    .refine(
      (p) => p !== "manual",
      "Choisissez une connexion automatique dans IA et réglages.",
    ),
  studio: z
    .object({
      studioLessonId: z.string().max(40),
      format: z.enum([
        "all",
        "choice",
        "gap",
        "order",
        "matching",
        "transform",
        "repair",
      ]),
    })
    .optional(),
});
async function handler(req: Request) {
  try {
    const body = requestSchema.parse(await jsonBody(req));
    let context: QuizDiagnosisContext, revision: string;
    if (body.labSession) {
      const loaded = await studioDiagnosisContext(
        body.sessionId,
        body.questionId,
        body.attemptId,
      );
      context = loaded.context;
      revision = loaded.revision;
      if (
        (body.answer ?? null) !== (context.answer ?? null) ||
        (body.responseText || "").normalize("NFC") !==
          (context.responseText || "").normalize("NFC")
      )
        return Response.json(
          { error: "La réponse affichée ne correspond pas à cet essai." },
          { status: 409 },
        );
    } else if (body.studio) {
      const lesson = STUDIO_LESSONS.find(
        (l) => l.id === body.studio!.studioLessonId,
      );
      if (
        !lesson ||
        !body.sessionId.startsWith(
          `studio-v3-${lesson.id}-${body.studio.format}-`,
        )
      )
        throw new Error("Cette séance n’appartient pas au prototype demandé.");
      const question = studioQuizSnapshot(lesson, body.studio.format).full.get(
        body.questionId,
      );
      if (!question) throw new Error("Question introuvable dans cette série.");
      revision = await quizRevision(question);
      context = {
        question,
        answer: body.answer,
        responseText: body.responseText,
        correct: gradeInteractiveAnswer(
          question,
          body.answer,
          body.responseText,
        ),
        lessonContext: JSON.stringify({
          objective: lesson.objective,
          construction: lesson.construction,
          signals: lesson.signals,
          contrast: lesson.contrast,
        }),
        level: lesson.level,
      };
    } else {
      const session = await db.practiceSession.findUniqueOrThrow({
        where: { id: body.sessionId },
        include: { answers: true },
      });
      if (session.kind !== "grammar")
        throw new Error("Cette aide concerne une séance de grammaire.");
      const meta = readQuizMeta(session.metaJson);
      const attempts = meta.quizAttempts.filter(
        (e) => e.questionId === body.questionId,
      );
      const event = body.attemptId
        ? attempts.find((e) => e.id === body.attemptId)
        : attempts.at(-1);
      if (body.attemptId && !event)
        return Response.json(
          {
            error: "Cet essai n’est plus celui affiché. Reprenez la question.",
          },
          { status: 409 },
        );
      const answer = session.answers.find(
        (a) => a.questionId === body.questionId,
      );
      if (!answer) throw new Error("Répondez d’abord à cette question.");
      const original = (
        JSON.parse(session.questionsJson) as PracticeQuestion[]
      ).find((q) => q.id === body.questionId);
      if (!original) throw new Error("Question étrangère à cette séance.");
      const question =
        event?.questionSnapshot ||
        repairConversationDuplicates(repairExplicitTransformation(original));
      const choice = event
        ? event.answer
        : answer.answer >= 0
          ? answer.answer
          : undefined;
      const text = event
        ? event.responseText
        : answer.responseText || undefined;
      if (
        (body.answer ?? null) !== (choice ?? null) ||
        (body.responseText || "").normalize("NFC") !==
          (text || "").normalize("NFC")
      )
        return Response.json(
          {
            error:
              "La réponse affichée ne correspond pas à cet essai. Actualisez ou réessayez la question.",
          },
          { status: 409 },
        );
      revision = event?.questionRevision || (await quizRevision(question));
      const lesson = session.reference
        ? await db.grammarLesson.findUnique({
            where: { id: session.reference },
            select: { lessonJson: true, level: true },
          })
        : null;
      const snapshot = meta.quizContext as
        { lessonJson?: string; level?: string } | undefined;
      context = {
        question,
        answer: choice,
        responseText: text,
        correct: event?.correct ?? answer.correct,
        lessonContext:
          snapshot?.lessonJson?.slice(0, 26000) || question.explanation,
        level: snapshot?.level || lesson?.level || "B1",
      };
    }
    if (body.questionRevision && body.questionRevision !== revision)
      return Response.json(
        {
          error:
            "La version de cette question a changé. Reprenez l’exercice avant de demander une explication.",
        },
        { status: 409 },
      );
    const result = await explainQuizResponse(context, revision, body.provider);
    if (body.labSession && result.diagnosis.status === "question_needs_review")
      await flagStudioReview(
        body.sessionId,
        body.questionId,
        revision,
        body.attemptId,
        result.diagnosis.diagnosis,
      );
    if (
      !body.studio &&
      !body.labSession &&
      result.diagnosis.status === "question_needs_review"
    ) {
      await db.$transaction(async (tx) => {
        const current = await tx.practiceSession.findUniqueOrThrow({
          where: { id: body.sessionId },
        });
        const meta = readQuizMeta(current.metaJson);
        const flags = Array.isArray(meta.quizReviewFlags)
          ? (meta.quizReviewFlags as {
              questionRevision: string;
              attemptId?: string;
            }[])
          : [];
        if (
          !flags.some(
            (f) =>
              f.questionRevision === revision && f.attemptId === body.attemptId,
          )
        )
          await tx.practiceSession.update({
            where: { id: current.id },
            data: {
              metaJson: JSON.stringify({
                ...meta,
                quizReviewFlags: [
                  ...flags,
                  {
                    questionRevision: revision,
                    attemptId: body.attemptId,
                    questionId: body.questionId,
                    reason: result.diagnosis.diagnosis,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }),
            },
          });
      });
    }
    return Response.json({
      ...result,
      questionRevision: revision,
      attemptId: body.attemptId,
    });
  } catch (error) {
    return failure(error);
  }
}
const legacyPost = withAIQueue("Grammaire · Comprendre ma réponse", handler);

const source = z.enum(["activity", "practice", "reading_exam", "competency_exam", "quiz", "writing"]);
const attemptSchema = z.object({ source, id: z.string().min(1).max(180) });
const clickSchema = z.discriminatedUnion("action", [
  attemptSchema
    .extend({
      action: z.literal("analyse"),
      questionIds: z.array(z.string().min(1).max(180)).min(1).max(300).optional(),
      provider: z.enum(providers).refine((p) => p !== "manual", "Choisissez une connexion automatique dans IA et réglages."),
    })
    .strict(),
  attemptSchema.extend({ action: z.literal("stop") }).strict(),
]);
const noStore = { headers: { "Cache-Control": "no-store" } };
function analysisFailure(error: unknown) {
  if (error instanceof AnalysisUnavailable)
    return Response.json({ error: error.message, code: error.code }, { status: error.status });
  if (error instanceof AnalysisOffError)
    return Response.json({ error: error.message, code: "analysis_off" }, { status: 409 });
  return failure(error);
}

/** What's saved for an attempt, per question. Reading never starts anything and never calls an AI. */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = attemptSchema.parse({ source: url.searchParams.get("source"), id: url.searchParams.get("id") });
    return Response.json(await readAttemptAnalysis(query.source, query.id), noStore);
  } catch (error) {
    return analysisFailure(error);
  }
}

/**
 * Two callers. `{ action, source, id }` is "Analyser mes réponses": it starts a job and answers at
 * once, so it has its own progress instead of a queue row. Anything else is today's single diagnosis.
 */
export async function POST(request: Request) {
  const body = await request
    .clone()
    .json()
    .catch(() => null);
  if (!body || typeof body !== "object" || !("action" in body)) return legacyPost(request);
  try {
    const click = clickSchema.parse(body);
    if (click.action === "stop") return Response.json(await stopAttemptAnalysis(click.source, click.id), noStore);
    return Response.json(await startAttemptAnalysis(click.source, click.id, click.provider, click.questionIds), noStore);
  } catch (error) {
    return analysisFailure(error);
  }
}
