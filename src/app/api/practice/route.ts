// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { formatSelectionSchema } from "@/lib/interactive-practice";
import { z } from "zod";
import {
  createPractice,
  answerPractice,
  resumePracticeAudio,
} from "@/lib/practice";
import {
  abandonRevision,
  answerRevision,
  deleteRevision,
  finishRevision,
  getRevisionOverview,
  revisionSessionView,
  revisionHistory,
  startRevision,
} from "@/lib/revision";
import { failure, jsonBody } from "@/lib/http";
import { providers } from "@/lib/ai/client";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    if (params.get("quizSessionId"))
      return Response.json(
        await resumePracticeAudio(params.get("quizSessionId")!),
      );
    const sessionId = params.get("sessionId");
    if (sessionId)
      return Response.json({
        session: await revisionSessionView(sessionId),
      });
    if (params.get("view") !== "history")
      return Response.json(await getRevisionOverview());
    const page = Math.max(1, Math.min(10000, Number(params.get("page") || 1)));
    const sort = ["date", "score", "duration"].includes(
      params.get("sort") || "",
    )
      ? params.get("sort")!
      : "date";
    const direction = params.get("direction") === "asc" ? "asc" : "desc";
    const kind = [
      "all",
      "vocabulary",
      "grammar",
      "mixed",
      "flashcards",
      "essentials",
    ].includes(params.get("kind") || "")
      ? params.get("kind") || "all"
      : "all";
    return Response.json(
      await revisionHistory({
        page,
        query: (params.get("q") || "").slice(0, 100),
        kind,
        sort,
        direction,
      }),
    );
  } catch (error) {
    return failure(error);
  }
}

async function queuedPOST(request: Request) {
  try {
    const body = await jsonBody(request);
    const action = z.string().parse(body?.action);
    if (action === "start") {
      const input = z
        .object({
          action: z.literal("start"),
          kind: z.enum(["vocabulary", "grammar"]),
          reference: z.string().optional(),
          exerciseSetId: z.string().optional(),
        })
        .parse(body);
      return Response.json(
        await createPractice(input.kind, input.reference, input.exerciseSetId),
      );
    }
    if (action === "answer") {
      const input = z
        .object({
          action: z.literal("answer"),
          sessionId: z.string(),
          questionId: z.string(),
          answer: z.number().int().min(0).max(3).optional(),
          responseText: z.string().max(2000).optional(),
          // The shell's count of earlier tries: it makes the same answer sent twice one try.
          attempt: z.number().int().min(0).max(1000).optional(),
        })
        .parse(body);
      return Response.json(
        await answerPractice(
          input.sessionId,
          input.questionId,
          input.answer,
          input.responseText,
          input.attempt,
        ),
      );
    }
    if (action === "startRevision") {
      const input = z
        .object({
          action: z.literal("startRevision"),
          mode: z.enum([
            "vocabulary",
            "grammar",
            "mixed",
            "flashcards",
            "essentials",
          ]),
          targetMode: z.enum(["time", "count"]),
          targetValue: z.number().int().min(5).max(20),
          includeOtherSaved: z.boolean().default(false),
          topicIds: z.array(z.string()).max(100).default([]),
          seriesId: z.string().optional(),
          seriesIds: z.array(z.string()).max(50).default([]),
          theme: z.string().trim().min(1).max(150).optional(),
          themes: z
            .array(z.string().trim().min(1).max(150))
            .max(100)
            .default([]),
          randomVocabulary: z.boolean().default(false),
          provider: z.enum(providers).default("manual"),
          response: z.string().max(250000).optional(),
          retrySessionId: z.string().optional(),
          practiceFormat: formatSelectionSchema.default("mixed"),
          focus: z.string().trim().max(600).optional(),
        })
        .parse(body);
      if (
        input.targetMode === "time" &&
        ![5, 10, 15].includes(input.targetValue)
      )
        throw new Error("Choisissez une durée de 5, 10 ou 15 minutes.");
      if (
        input.targetMode === "count" &&
        ![5, 10, 20].includes(input.targetValue)
      )
        throw new Error("Choisissez 5, 10 ou 20 questions.");
      return Response.json(await startRevision(input));
    }
    if (action === "answerRevision") {
      const input = z
        .object({
          action: z.literal("answerRevision"),
          sessionId: z.string(),
          questionId: z.string(),
          answer: z.number().int().min(0).max(3).optional(),
          responseText: z.string().max(2000).optional(),
          reveal: z.boolean().optional(),
        })
        .parse(body);
      return Response.json(await answerRevision(input));
    }
    if (action === "finishRevision") {
      const input = z
        .object({ action: z.literal("finishRevision"), sessionId: z.string() })
        .parse(body);
      return Response.json(await finishRevision(input.sessionId));
    }
    if (action === "abandonRevision") {
      const input = z
        .object({ action: z.literal("abandonRevision"), sessionId: z.string() })
        .parse(body);
      return Response.json(await abandonRevision(input.sessionId));
    }
    if (action === "deleteRevision") {
      const input = z
        .object({ action: z.literal("deleteRevision"), sessionId: z.string() })
        .parse(body);
      return Response.json(await deleteRevision(input.sessionId));
    }
    throw new Error("Action de révision inconnue.");
  } catch (error) {
    return failure(error);
  }
}

const queuedPractice = withAIQueue("Exercices de pratique", queuedPOST);
export async function POST(request: Request) {
  try {
    const body = await jsonBody(request.clone());
    if (["start", "answer"].includes(body?.action)) return queuedPOST(request);
    return queuedPractice(request);
  } catch (error) {
    return failure(error);
  }
}
