// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { withAIQueue, reportAIQueueStage } from "@/lib/ai/request-queue";
import {
  resolveStudioLesson,
  studioRevisionId,
  ensureStudioRevision,
} from "@/lib/grammar-lab/studio-exercises";
import {
  initialStudioExamples,
  validateStudioExamples,
} from "@/lib/grammar-lab/studio-examples";
import { generateStudioExamples } from "@/lib/grammar-lab/studio-example-generation";
import { failure, jsonBody } from "@/lib/http";
export const maxDuration = 600;
const mode = "studio-example-set",
  version = "studio-examples-v1";
async function current(lessonId: string) {
  const lesson = await resolveStudioLesson(lessonId),
    revisionId = studioRevisionId(lesson),
    row = await db.grammarLabSession.findFirst({
      where: { revisionId, mode },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  return {
    lesson,
    revisionId,
    examples: row
      ? validateStudioExamples(JSON.parse(row.checksJson).examples, lesson)
      : validateStudioExamples(initialStudioExamples(lesson), lesson),
    id: row?.id || null,
  };
}
export async function GET(req: Request) {
  try {
    const id = z
        .string()
        .min(1)
        .max(60)
        .parse(new URL(req.url).searchParams.get("lessonId")),
      data = await current(id);
    return Response.json({ examples: data.examples, id: data.id });
  } catch (error) {
    return failure(error);
  }
}
async function handler(req: Request) {
  try {
    const body = z
        .object({
          lessonId: z.string().min(1).max(60),
          provider: z.enum(providers).refine((p) => p !== "manual"),
          requestId: z.string().uuid(),
        })
        .parse(await jsonBody(req)),
      snapshot = await current(body.lessonId),
      id = `studio-example-set:${body.requestId}`,
      existing = await db.grammarLabSession.findUnique({ where: { id } });
    if (existing) {
      if (existing.revisionId !== snapshot.revisionId)
        throw new Error("Cette demande appartient à une autre version.");
      return Response.json({
        examples: validateStudioExamples(
          JSON.parse(existing.checksJson).examples,
          snapshot.lesson,
        ),
        id,
      });
    }
    reportAIQueueStage("Studio · Créer et vérifier trois nouveaux exemples");
    const examples = await generateStudioExamples(
      snapshot.lesson,
      snapshot.examples,
      (p) => generate(body.provider, p, { feature: "studio-examples", task: "grammar-analysis" }),
    );
    if (
      !(await db.grammarLabLesson.findUnique({
        where: { id: `studio:${body.lessonId}` },
      }))
    )
      await ensureStudioRevision(snapshot.lesson);
    await db.$transaction(async (tx) => {
      const root = await tx.grammarLabLesson.findUniqueOrThrow({
        where: { id: `studio:${body.lessonId}` },
      });
      if (root.activeRevisionId !== snapshot.revisionId)
        throw new Error(
          "La leçon a changé. Vos exemples précédents sont conservés ; rechargez la nouvelle version.",
        );
      await tx.grammarLabSession.upsert({
        where: { id },
        create: {
          id,
          revisionId: snapshot.revisionId,
          mode,
          status: "completed",
          checksJson: JSON.stringify({
            version,
            provider: body.provider,
            examples,
            review: { approved: true },
            previousId: snapshot.id,
          }),
        },
        update: {},
      });
    });
    return Response.json({ examples, id });
  } catch (error) {
    return failure(error);
  }
}
export const POST = withAIQueue(
  "Grammar Studio · Renouveler les exemples",
  handler,
);
