// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers, providerStatus } from "@/lib/ai/client";
import { withAIQueue, reportAIQueueStage } from "@/lib/ai/request-queue";
import { jsonBody, failure } from "@/lib/http";
import {
  generateLabLesson,
  renewLabExamples,
} from "@/lib/grammar-lab/generation";
import { loadLabLesson, saveLabRevision } from "@/lib/grammar-lab/store";
export const maxDuration = 600;
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const record = await loadLabLesson(id);
    if (!record)
      return Response.json({ error: "Leçon introuvable." }, { status: 404 });
    const rows = await db.grammarLabRevision.findMany({
      where: { lessonId: id },
      orderBy: { number: "desc" },
      select: { id: true, number: true, createdAt: true },
    });
    return Response.json({
      activeRevisionId: record.revisionId,
      revisions: rows.length
        ? rows
        : [{ id: record.revisionId, number: 1, createdAt: record.createdAt }],
    });
  } catch (error) {
    return failure(error);
  }
}
async function handler(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = z
      .object({
        revisionId: z.string().min(1),
        mode: z.enum(["full", "examples"]),
        blockId: z.string().optional(),
        provider: z.enum(providers).refine((p) => p !== "manual"),
        context: z.string().max(1200).default(""),
      })
      .parse(await jsonBody(req));
    const current = await loadLabLesson(id);
    if (!current || current.revisionId !== body.revisionId)
      throw new Error(
        "Cette version n’est plus active. Rechargez avant de créer une nouvelle version.",
      );
    const run = (prompt: string) =>
      generate(body.provider, prompt, { feature: "grammar-lab-revision", task: "grammar-analysis" });
    const previousRequest = current.metadata.request as
      { context?: unknown } | undefined;
    const result =
      body.mode === "full"
        ? await generateLabLesson(
            {
              topic: current.lesson.plan.topic,
              level: current.lesson.plan.level,
              context:
                body.context ||
                (typeof previousRequest?.context === "string"
                  ? previousRequest.context
                  : ""),
            },
            run,
            (stage) => reportAIQueueStage(`Grammaire Lab · ${stage}`),
          )
        : await renewLabExamples(current.lesson, body.blockId || "", run);
    return Response.json(
      await saveLabRevision(
        result.lesson,
        {
          ...current.metadata,
          ...result.metadata,
          provider: body.provider,
          model: providerStatus().find((p) => p.id === body.provider)?.model,
          previousRevisionId: body.revisionId,
        },
        id,
        body.revisionId,
      ),
    );
  } catch (error) {
    return failure(error);
  }
}
export const POST = withAIQueue(
  "Grammaire Lab · Créer une nouvelle version",
  handler,
);
