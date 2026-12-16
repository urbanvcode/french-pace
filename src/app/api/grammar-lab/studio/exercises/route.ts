// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import {
  initializeStudioExercises,
  listStudioSets,
  listStudioAttempts,
  startStudioAttempt,
  answerStudioAttempt,
  saveStudioCursor,
  deleteStudioRecord,
  studioSet,
} from "@/lib/grammar-lab/studio-exercises";
export const dynamic = "force-dynamic";
const id = z.string().min(1).max(160);
export async function GET(req: Request) {
  try {
    const info = new URL(req.url).searchParams.get("setInfo");
    if (info) {
      const set = await studioSet(id.parse(info));
      return Response.json({
        id: set.id,
        title: set.data.titleFrench,
        format: set.data.format,
        focus: set.data.focus,
        source: set.data.source,
        count: set.data.questions.length,
        createdAt: set.createdAt.toISOString(),
        revisionId: set.revisionId,
        revisionNumber: set.revision.number,
        latestAttempt: null,
      });
    }
    const url = new URL(req.url),
      page = z.coerce
        .number()
        .int()
        .min(0)
        .max(10000)
        .parse(url.searchParams.get("page") || 0),
      setId = url.searchParams.get("setId");
    return Response.json(
      setId
        ? await listStudioAttempts(
            id.parse(setId),
            page,
            z
              .enum(["all", "active", "completed"])
              .parse(url.searchParams.get("status") || "all"),
          )
        : await listStudioSets(
            id.parse(url.searchParams.get("lessonId")),
            page,
            (url.searchParams.get("search") || "").slice(0, 100),
          ),
    );
  } catch (error) {
    return failure(error);
  }
}
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("initialize"), lessonId: id }),
  z.object({
    action: z.literal("start"),
    setId: id,
    sessionId: id.optional(),
    replay: z.boolean().default(false),
    review: z.boolean().default(false),
    format: z.string().max(40).default("all"),
  }),
  z.object({
    action: z.literal("answer"),
    sessionId: id,
    questionId: id,
    answer: z.number().int().min(0).max(3).optional(),
    responseText: z.string().max(10000).optional(),
  }),
  z.object({
    action: z.literal("progress"),
    sessionId: id,
    cursor: z.object({
      index: z.number().int().min(0).max(99),
      choice: z.number().int().min(0).max(3).nullable(),
      responseText: z.string().max(10000),
      finished: z.boolean(),
      draft: z.boolean(),
      attemptCount: z.number().int().min(0).optional(),
    }),
  }),
  z.object({
    action: z.literal("delete"),
    id,
    kind: z.enum(["set", "attempt"]),
  }),
]);
export async function POST(req: Request) {
  try {
    const body = schema.parse(await jsonBody(req));
    switch (body.action) {
      case "initialize":
        return Response.json(await initializeStudioExercises(body.lessonId));
      case "start":
        return Response.json(
          await startStudioAttempt(
            body.setId,
            body.sessionId,
            body.replay,
            body.format,
            body.review,
          ),
        );
      case "answer":
        return Response.json(
          await answerStudioAttempt(
            body.sessionId,
            body.questionId,
            body.answer,
            body.responseText,
          ),
        );
      case "progress":
        await saveStudioCursor(body.sessionId, body.cursor);
        return Response.json({ ok: true });
      case "delete":
        await deleteStudioRecord(body.id, body.kind);
        return Response.json({ ok: true });
    }
  } catch (error) {
    return failure(error);
  }
}
