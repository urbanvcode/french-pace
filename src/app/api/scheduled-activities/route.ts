// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { speakingProgressSchema } from "@/lib/schedule/speaking-content";
import { jobOfRequest, withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { providers } from "@/lib/ai/client";
import {
  activityAttemptView,
  activityGenerationProgress,
  activityHistory,
  activityResources,
  chooseActivityResource,
  correctActivityText,
  evaluateActivityAttempt,
  findScheduledActivity,
  generateActivityAttempt,
  isAbandonedAttempt,
  listScheduledActivities,
  repeatActivityAttempt,
  saveActivityResponses,
} from "@/lib/server/scheduled-activities";

import { anotherAtelierExample, atelierExample, atelierPromptId, atelierWriting, finishAtelier, keepWeakPoints, keepWords, playAtelierMove, retryAtelierMove, reviewAtelierProduction, saveAtelierProduction } from "@/lib/server/ateliers";

export const runtime = "nodejs";
// Background preparations use "prep-<uuid>"; a learner may open or resume one.
const activityRequestId = z
  .string()
  .regex(/^(?:prep-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    if (params.get("progress")) {
      const requestId = activityRequestId.parse(params.get("progress"));
      const [progress, job] = await Promise.all([activityGenerationProgress(requestId), jobOfRequest(requestId)]);
      const live = job && ["queued", "processing", "pausing", "paused"].includes(job.status);
      // Stopped while it waited its turn, it never began: nothing else would say so.
      const preparation = !live && job?.status === "stopped" && progress.stage !== "ready" ? { ...progress, stage: "failed" as const, error: "Génération arrêtée." } : { ...progress, ...(live ? { job } : {}) };
      return Response.json({ preparation }, { headers: { "Cache-Control": "no-store" } });
    }
    if (params.get("attempt"))
      return Response.json({
        attempt: await activityAttemptView(params.get("attempt")!),
      });
    const scheduleId = params.get("schedule"),
      activityId = params.get("activity");
    if (scheduleId && activityId) {
      const found = await findScheduledActivity(scheduleId, activityId);
      const history = await activityHistory(scheduleId, activityId);
      // A failed preparation older than a finished version has been replaced: it doesn't hide it.
      const finished = history.findIndex((a) => a.status === "completed");
      const latest =
        history.find((a, index) =>
          !(a.status === "failed" && finished >= 0 && index > finished) &&
          [
            "in_progress",
            "pending",
            "generating",
            "evaluating",
            "failed",
          ].includes(a.status),
        ) || history[0];
      return Response.json({
        task: found
          ? { scheduleId, dateKey: found.day.dateKey, activity: found.activity }
          : null,
        resources:
          found && ["grammar", "vocabulary"].includes(found.activity.skill)
            ? await activityResources(scheduleId, found.activity)
            : null,
        history,
        attempt: latest ? await activityAttemptView(latest.id) : null,
      });
    }
    return Response.json({
      tasks: await listScheduledActivities(scheduleId || undefined),
    });
  } catch (error) {
    return failure(error);
  }
}
async function queuedPOST(request: Request) {
  try {
    const body = await jsonBody(request);
    const action = z
      .enum(["generate", "repeat", "evaluate", "save", "help", "resource", "play", "retry", "production", "writing", "finish", "text"])
      .parse(body.action);
    if (action === "repeat") {
      const input = z
        .object({
          sourceId: z.string().min(1),
          requestId: z.string().uuid(),
        })
        .parse(body);
      return Response.json(await repeatActivityAttempt(input));
    }
    if (action === "generate") {
      const input = z
        .object({
          scheduleId: z.string().min(1),
          activityId: z.string().min(1),
          requestId: activityRequestId,
          provider: z.enum(providers),
          response: z.string().max(250000).optional(),
        })
        .parse(body);
      return Response.json(await generateActivityAttempt(input));
    }
    if (action === "resource") {
      const input = z
        .object({
          scheduleId: z.string(),
          activityId: z.string(),
          resourceId: z.string(),
        })
        .parse(body);
      return Response.json({
        resource: await chooseActivityResource(
          input.scheduleId,
          input.activityId,
          input.resourceId,
        ),
      });
    }
    const id = z.string().min(1).parse(body.attemptId);
    if (action === "play") {
      const input = z
        .object({ key: z.string().min(3).max(40), answer: z.string().max(200).optional(), help: z.boolean().optional() })
        .parse(body);
      return Response.json(await playAtelierMove(id, input));
    }
    if (action === "retry") {
      const input = z.object({ key: z.string().min(3).max(40), answer: z.string().max(200) }).parse(body);
      return Response.json(await retryAtelierMove(id, input));
    }
    if (action === "finish") {
      await finishAtelier(id);
      return Response.json({ attempt: await activityAttemptView(id) });
    }
    if (action === "writing") return Response.json(await atelierWriting(id));
    if (action === "production") {
      const input = z.object({ text: z.string().max(2000), provider: z.enum(providers).optional(), example: z.boolean().optional() }).parse(body);
      // With a provider it writes another one; without, it shows the one there.
      if (input.example) return Response.json(input.provider ? await anotherAtelierExample(id, input.provider) : await atelierExample(id));
      return Response.json(
        input.provider ? await reviewAtelierProduction(id, input.text, input.provider) : await saveAtelierProduction(id, input.text),
      );
    }
    if (action === "help") {
      await db.scheduledActivityAttempt.update({
        where: { id },
        data: { helpUsed: true },
      });
      return Response.json({ ok: true });
    }
    if (action === "text") {
      const input = z.object({ passage: z.number().int().min(0).max(8), responses: z.record(z.string(), z.string().max(2000)), revision: z.number().int().min(0) }).parse(body);
      return Response.json(await correctActivityText(id, input.passage, input.responses, input.revision));
    }
    if (action === "save") {
      const input = z
        .object({
          responses: z.union([speakingProgressSchema, z.record(z.string(), z.string().max(2000))]),
          revision: z.number().int().min(0),
        })
        .parse(body);
      return Response.json(
        await saveActivityResponses(id, input.responses, input.revision),
      );
    }
    const input = z
      .object({
        provider: z.enum(providers),
        response: z.string().max(250000).optional(),
      })
      .parse(body);
    return Response.json(
      await evaluateActivityAttempt(id, input.provider, input.response),
    );
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await jsonBody(request);
    // Starting over removes every version of the activity, prepared ones included.
    if (body.all === true) {
      const { scheduleId, activityId } = z
        .object({ scheduleId: z.string().min(1), activityId: z.string().min(1) })
        .parse(body);
      const attempts = await db.scheduledActivityAttempt.findMany({
        where: { scheduleId, activityId },
      });
      if (
        attempts.some(
          (attempt) =>
            ["generating", "evaluating"].includes(attempt.status) &&
            !isAbandonedAttempt(attempt),
        )
      )
        return Response.json(
          { error: "Attendez la fin de la génération ou de la correction en cours avant de recommencer." },
          { status: 409 },
        );
      // What the exercises showed outlives them: weak points go to La Revanche first.
      await keepWeakPoints(attempts);
      await keepWords(attempts);
      await db.$transaction(async (tx) => {
        await tx.scheduledActivityAttempt.deleteMany({ where: { scheduleId, activityId } });
        const writingPromptIds = attempts.flatMap((a) => [atelierPromptId(a.id), ...(a.writingPromptId ? [a.writingPromptId] : [])]);
        const practiceSessionIds = attempts.flatMap((a) => (a.practiceSessionId ? [a.practiceSessionId] : []));
        if (writingPromptIds.length)
          await tx.writingPrompt.deleteMany({ where: { id: { in: writingPromptIds } } });
        if (practiceSessionIds.length)
          await tx.practiceSession.deleteMany({ where: { id: { in: practiceSessionIds } } });
      });
      return Response.json({ ok: true, deleted: attempts.map((a) => a.id) });
    }
    const { attemptId, scheduleId, activityId } = z
      .object({
        attemptId: z.string().min(1),
        scheduleId: z.string().min(1),
        activityId: z.string().min(1),
      })
      .parse(body);
    const attempt = await db.scheduledActivityAttempt.findFirstOrThrow({
      where: { id: attemptId, scheduleId, activityId },
    });
    if (
      ["generating", "evaluating"].includes(attempt.status) &&
      !isAbandonedAttempt(attempt)
    ) {
      return Response.json(
        { error: "Attendez la fin de la génération ou de la correction." },
        { status: 409 },
      );
    }
    await keepWords([attempt]);
    await db.$transaction(async (tx) => {
      await tx.scheduledActivityAttempt.delete({ where: { id: attemptId } });
      // A workshop's own sentences, when it has some.
      await tx.writingPrompt.deleteMany({ where: { id: atelierPromptId(attemptId) } });
      if (attempt.writingPromptId) {
        await tx.writingPrompt.delete({
          where: { id: attempt.writingPromptId },
        });
      }
      if (attempt.practiceSessionId) {
        await tx.practiceSession.delete({
          where: { id: attempt.practiceSessionId },
        });
      }
    });
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Activité de pratique", queuedPOST);
