// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { requireExercise } from "@/lib/schedule/read-exercise";
import { withAIQueue } from "@/lib/ai/request-queue";
import { createHash } from "node:crypto";
import { writingRequest } from "@/lib/writing/requests";
import { finalizeEvaluation, readEvaluation } from "@/lib/writing/evaluation";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers, turnDeadline } from "@/lib/ai/client";
import { evaluationSchema, parseJson, wordCount } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";
import {
  activityJudgementExtension,
  finalizeActivityEvaluation,
} from "@/lib/writing/activity-evaluation";
import {
  activityFromReply,
  activityPrompt,
  isJudgementReply,
  judgeActivity,
  judgementVersion,
  judgePractice,
  practiceFromReply,
  practicePrompt,
} from "@/lib/writing/judgement/server";
import { recordLinkedSubmission } from "@/lib/server/schedule-links";
async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        promptId: z.string(),
        userText: z.string().trim().min(20).max(20000),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(200000).optional(),
        force: z.boolean().default(false),
        requestId: z.string().min(8).max(100).optional(),
      })
      .parse(await jsonBody(req));
    const task = await db.writingPrompt.findUniqueOrThrow({
      where: { id: b.promptId },
    });
    const activityAttempt = await db.scheduledActivityAttempt.findUnique({
      where: { writingPromptId: task.id },
    });
    const linked = activityAttempt
      ? JSON.parse(activityAttempt.activityJson)
      : null;
    // An écrit activity is a real exam-format task: it is corrected with the
    // full writing rubric, while still completing its activity.
    const activity = linked?.skill === "writing" ? null : linked;
    const practiceInstructions = activityAttempt
      ? requireExercise(activityAttempt).instructions
      : task.instructions;
    // Chunk M.2: both go through the one writing judgement. The task's target level is not part of it.
    const extension = activity ? activityJudgementExtension(activity) : null;
    const prompt = extension
      ? activityPrompt(b.userText, practiceInstructions, extension)
      : practicePrompt(b.userText, task);
    if (!b.force) {
      const saved = await db.writingSubmission.findFirst({
        where: { promptId: b.promptId, userText: b.userText },
        orderBy: { submittedAt: "desc" },
      });
      if (
        saved &&
        readEvaluation(saved.feedbackJson) &&
        (!activity || readEvaluation(saved.feedbackJson)?.schemaVersion === 3)
      ) {
        await db.scheduledActivityAttempt.updateMany({
          where: { writingPromptId: task.id },
          data: {
            submissionId: saved.id,
            status: "completed",
            completedAt: saved.submittedAt,
          },
        });
        return Response.json({
          id: saved.id,
          result: readEvaluation(saved.feedbackJson),
          reused: true,
        });
      }
    }
    if (b.provider === "manual" && !b.response)
      return Response.json({ prompt });
    if (b.force && !b.requestId)
      throw new Error("Identifiant de demande requis.");
    const hash = createHash("sha256")
      .update(
        JSON.stringify([
          task.id,
          task.instructions,
          task.targetCefr,
          task.minWords,
          task.maxWords,
          b.userText,
          ...(activity ? ["activity-evaluation-v3"] : []),
          judgementVersion,
        ]),
      )
      .digest("hex");
    const key = `evaluation:${b.promptId}:${b.force ? b.requestId : hash}`;
    const value = await writingRequest(
      key,
      b.promptId,
      "evaluation",
      async () => {
        const ask = (p: string) =>
          generate(b.provider, p, {
            feature: "writing-correction",
            task: "writing-correction",
          });
        // Said again in plain words, with nothing of the marking within its reach.
        const reword = (p: string) =>
          generate(b.provider, p, {
            feature: "writing-correction",
            task: "writing-assistance",
            deadlines: [turnDeadline(60_000)],
          });
        const raw = b.response ? parseJson(b.response) : null;
        // A manual reply made with an earlier rubric is still accepted, as before.
        const result = extension
          ? raw
            ? isJudgementReply(raw)
              ? activityFromReply(
                  raw,
                  b.userText,
                  practiceInstructions,
                  extension,
                )
              : finalizeActivityEvaluation(raw, b.userText, activity!.skill)
            : await judgeActivity(
                b.userText,
                practiceInstructions,
                extension,
                ask,
                reword,
              )
          : raw
            ? isJudgementReply(raw)
              ? practiceFromReply(raw, b.userText, task)
              : (raw as { schemaVersion?: number }).schemaVersion === 2
                ? finalizeEvaluation(raw, b.userText, task)
                : evaluationSchema.parse(raw)
            : await judgePractice(b.userText, task, ask, reword);
        const {
          estimatedCefr,
          estimatedNclc,
          scoreGrammar,
          scoreVocabulary,
          scoreCoherence,
        } = result;
        const submission = await db.writingSubmission.create({
          data: {
            promptId: b.promptId,
            userText: b.userText,
            wordCount: wordCount(b.userText),
            estimatedCefr,
            estimatedNclc,
            scoreGrammar,
            scoreVocabulary,
            scoreCoherence,
            feedbackJson: JSON.stringify(result),
          },
        });
        return { id: submission.id, result };
      },
    );
    await db.scheduledActivityAttempt.updateMany({
      where: { writingPromptId: task.id },
      data: {
        submissionId: value.id,
        status: "completed",
        completedAt: new Date(),
      },
    });
    const scheduled = await recordLinkedSubmission(
      "writing",
      task.id,
      value.id,
    );
    return Response.json({ ...value, scheduled });
  } catch (e) {
    return failure(e);
  }
}

export const POST = withAIQueue("Expression écrite", queuedPOST);
