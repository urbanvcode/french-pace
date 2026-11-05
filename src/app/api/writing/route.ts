import { requireExercise } from "@/lib/schedule/read-exercise";
import { withAIQueue } from "@/lib/ai/request-queue";
import { createHash } from "node:crypto";
import { writingRequest } from "@/lib/writing/requests";
import { finalizeEvaluation, readEvaluation } from "@/lib/writing/evaluation";
import { generateWritingEvaluation } from "@/lib/writing/generate-evaluation";
import { z } from "zod";
import { db } from "@/lib/db";
import { writingPrompt } from "@/lib/ai/prompts";
import { generate, providers } from "@/lib/ai/client";
import { evaluationSchema, parseJson, wordCount } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";
import { generateValidatedJson } from "@/lib/ai/validated-json";
import {
  activityEvaluationPrompt,
  discardUnsupportedActivityQuotes,
  finalizeActivityEvaluation,
  repairActivityEvaluationPrompt,
} from "@/lib/writing/activity-evaluation";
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
    const prompt = activity
      ? activityEvaluationPrompt(activity, practiceInstructions, b.userText)
      : writingPrompt(task.instructions, b.userText, task.targetCefr, task);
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
        ]),
      )
      .digest("hex");
    const key = `evaluation:${b.promptId}:${b.force ? b.requestId : hash}`;
    const value = await writingRequest(
      key,
      b.promptId,
      "evaluation",
      async () => {
        const raw = b.response
          ? parseJson(b.response)
          : activity
            ? await generateValidatedJson(
                prompt,
                (p) => generate(b.provider, p, { feature: "writing-correction", task: "writing-correction" }),
                (() => {
                  let validationAttempt = 0;
                  return (value: unknown) => {
                    validationAttempt++;
                    try {
                      return finalizeActivityEvaluation(
                        value,
                        b.userText,
                        activity.skill,
                      );
                    } catch (error) {
                      if (validationAttempt < 3) throw error;
                      return finalizeActivityEvaluation(
                        discardUnsupportedActivityQuotes(value, b.userText),
                        b.userText,
                        activity.skill,
                      );
                    }
                  };
                })(),
                (issue, previousResponse) =>
                  repairActivityEvaluationPrompt(
                    prompt,
                    issue,
                    previousResponse,
                  ),
              )
            : await generateWritingEvaluation(
                prompt,
                b.userText,
                task,
                (p) => generate(b.provider, p, { feature: "writing-correction", task: "writing-correction" }),
              );
        // Preserve manual exchanges made with the previous rubric.
        const result = activity
          ? finalizeActivityEvaluation(raw, b.userText, activity.skill)
          : b.response &&
              (raw as { schemaVersion?: number }).schemaVersion !== 2
            ? evaluationSchema.parse(raw)
            : finalizeEvaluation(raw, b.userText, task);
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
    const scheduled = await recordLinkedSubmission("writing", task.id, value.id);
    return Response.json({ ...value, scheduled });
  } catch (e) {
    return failure(e);
  }
}

export const POST = withAIQueue("Expression écrite", queuedPOST);
