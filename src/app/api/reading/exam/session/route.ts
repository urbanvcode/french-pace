import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { scoringVersion } from "@/lib/exam-scoring";
import {
  examConfigSchema,
  letterSchema,
  publicExam,
  makeBlueprint,
  type ExamUnit,
} from "@/lib/reading-exam";
import {
  gradeExam,
  isExpired,
  type AttemptMeta,
  type ExamAnswers,
} from "@/lib/reading-exam-session";

export async function POST(request: Request) {
  try {
    const body = z
      .object({
        lessonId: z.string(),
        action: z.enum(["start", "save", "finish", "correct"]),
        mode: z.enum(["practice", "simulation"]).optional(),
        sessionId: z.string().optional(),
        fresh: z.boolean().optional(),
        answers: z.record(z.string(), letterSchema).optional(),
        flags: z.array(z.string()).max(40).optional(),
        index: z.number().int().nonnegative().optional(),
        questionId: z.string().optional(),
        activePracticeSeconds: z.number().int().min(0).max(31536000).optional(),
      })
      .parse(await jsonBody(request));
    const set = await db.practiceSession.findFirst({
      where: {
        kind: "reading_exam_set",
        reference: body.lessonId,
        status: "completed",
      },
    });
    if (!set) throw new Error("Cette série de lecture n'existe pas.");
    let units: ExamUnit[] = JSON.parse(set.questionsJson);
    const config = examConfigSchema.parse(JSON.parse(set.metaJson!).config);
    // Older generated batches omitted difficulty metadata. Recover only when
    // every unit still matches the original deterministic generation plan.
    const blueprint = makeBlueprint(config);
    const matchesPlan =
      units.length === blueprint.length &&
      units.every(
        (unit, i) =>
          unit.id === blueprint[i].id &&
          unit.type === blueprint[i].type &&
          unit.questions.length === blueprint[i].count,
      );
    if (matchesPlan && units.some((unit) => !unit.difficultyLevel)) {
      units = units.map((unit, i) => ({
        ...unit,
        difficultyLevel:
          unit.difficultyLevel ??
          (blueprint[i].level as NonNullable<ExamUnit["difficultyLevel"]>),
      }));
      await db.practiceSession.update({
        where: { id: set.id },
        data: { questionsJson: JSON.stringify(units) },
      });
    }
    const questions = units.flatMap((u) => u.questions);
    const ids = new Set(questions.map((q) => q.id));
    let session = body.sessionId
      ? await db.practiceSession.findFirst({
          where: {
            id: body.sessionId,
            kind: "reading_exam_attempt",
            reference: body.lessonId,
          },
        })
      : null;
    if (body.sessionId && !session)
      throw new Error("Session introuvable. Démarrez une nouvelle tentative.");
    if (body.action !== "start" && !session)
      throw new Error("Démarrez une session avant de répondre.");
    if (!session) {
      if (!body.fresh)
        session = await db.practiceSession.findFirst({
          where: {
            kind: "reading_exam_attempt",
            reference: body.lessonId,
            status: "in_progress",
          },
          orderBy: { createdAt: "desc" },
        });
      if (!session) {
        const mode = body.mode ?? "practice";
        const duration = publicExam("", config, units).durationSeconds;
        const meta: AttemptMeta = {
          mode,
          startedAt: Date.now(),
          deadlineAt:
            mode === "simulation" ? Date.now() + duration * 1000 : null,
          flags: [],
          index: 0,
        };
        session = await db.practiceSession.create({
          data: {
            kind: "reading_exam_attempt",
            reference: body.lessonId,
            questionsJson: "{}",
            metaJson: JSON.stringify(meta),
            questionCount: questions.length,
          },
        });
      }
    }
    let answers: ExamAnswers = JSON.parse(session.questionsJson);
    let meta: AttemptMeta = JSON.parse(session.metaJson!);
    const expired = isExpired(meta);
    const finished = session.status === "completed";
    if (
      finished &&
      meta.completedDurationSeconds === undefined &&
      session.durationSeconds !== null
    )
      meta.completedDurationSeconds = session.durationSeconds;
    if (
      finished &&
      matchesPlan &&
      (meta.result?.estimate.status === "insufficient" ||
        meta.result?.estimate.version !== scoringVersion)
    ) {
      const recalculated = gradeExam(
        units,
        answers,
        config.exam,
        config.scope === "full",
      );
      if (recalculated.estimate.status === "provisional") {
        meta = { ...meta, result: recalculated };
        await db.practiceSession.update({
          where: { id: session.id },
          data: { metaJson: JSON.stringify(meta) },
        });
      }
    }
    if (!finished && !expired && body.action !== "start") {
      if (body.answers && Object.keys(body.answers).some((id) => !ids.has(id)))
        throw new Error("Une réponse ne correspond pas à cette série.");
      if (body.flags?.some((id) => !ids.has(id)))
        throw new Error("Question signalée invalide.");
      answers = body.answers ?? answers;
      meta = {
        ...meta,
        flags: body.flags ?? meta.flags,
        index: Math.min(body.index ?? meta.index, questions.length - 1),
        ...(meta.mode === "practice" && body.activePracticeSeconds !== undefined
          ? { activePracticeSeconds: body.activePracticeSeconds }
          : {}),
      };
    }
    const finish = !finished && (expired || body.action === "finish");
    if (finish)
      meta.completedDurationSeconds =
        meta.mode === "practice" && meta.activePracticeSeconds !== undefined
          ? meta.activePracticeSeconds
          : Math.floor(
              (Math.min(Date.now(), meta.deadlineAt ?? Date.now()) -
                meta.startedAt) /
                1000,
            );
    if (!finished && (finish || body.action !== "start")) {
      await db.$transaction(async (tx) => {
        const result = finish
          ? gradeExam(units, answers, config.exam, config.scope === "full")
          : null;
        if (result) meta.result = result;
        const changed = await tx.practiceSession.updateMany({
          where: {
            id: session.id,
            status: "in_progress",
            questionsJson: session.questionsJson,
            metaJson: session.metaJson,
          },
          data: {
            questionsJson: JSON.stringify(answers),
            metaJson: JSON.stringify(meta),
            ...(result
              ? {
                  status: "completed",
                  score: result.score,
                  completedAt: new Date(),
                  durationSeconds: meta.completedDurationSeconds,
                }
              : {}),
          },
        });
        if (!changed.count)
          throw new Error(
            "La session a changé dans une autre fenêtre. Rechargez pour reprendre les réponses enregistrées.",
          );
        if (result) {
          const quizAttempt = await tx.quizAttempt.create({
            data: {
              lessonId: body.lessonId,
              answersJson: JSON.stringify(answers),
              score: result.score,
              total: result.total,
            },
          });
          meta.quizAttemptId = quizAttempt.id;
          await tx.practiceSession.update({
            where: { id: session.id },
            data: { metaJson: JSON.stringify(meta) },
          });
        }
      });
    }
    const correction =
      body.action === "correct" && meta.mode === "practice"
        ? questions.find((q) => q.id === body.questionId)
        : undefined;
    return Response.json({
      sessionId: session.id,
      meta,
      answers,
      serverNow: Date.now(),
      result:
        finished || finish
          ? (meta.result ??
            gradeExam(units, answers, config.exam, config.scope === "full"))
          : null,
      correction: correction
        ? {
            id: correction.id,
            correctOption: correction.correctOption,
            explanation: correction.explanation,
            distractorNotes: correction.distractorNotes,
            evidence: correction.evidence,
          }
        : undefined,
    });
  } catch (error) {
    return failure(error);
  }
}
