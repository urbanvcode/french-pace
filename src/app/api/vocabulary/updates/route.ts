import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { createCardJob, advanceCardJob, jobView } from "@/lib/vocabulary-jobs";
import {
  validateComplete,
  contentMetadata,
  CARD_CONTENT_VERSION,
} from "@/lib/vocabulary-cards";
async function resolveScope(seriesId?: string, listId?: string) {
  if (seriesId && listId) throw new Error("Choisissez une seule collection.");
  if (seriesId) {
    const series = await db.dailyWordSet.findUniqueOrThrow({
      where: { id: seriesId },
    });
    return {
      key: `series:${seriesId}`,
      ids: z.array(z.string()).parse(JSON.parse(series.wordIdsJson)),
    };
  }
  if (listId) {
    const list = await db.vocabularyList.findUniqueOrThrow({
      where: { id: listId },
      include: { words: true },
    });
    return {
      key: `list:${listId}`,
      ids: list.words.map((word) => word.wordId),
    };
  }
  return undefined;
}
async function latestJob(scopeKey?: string, activeOnly = false) {
  const jobs = await db.practiceSession.findMany({
    where: {
      kind: "vocabulary_update_job",
      ...(activeOnly ? { status: { not: "complete" } } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  return jobs.find(
    (job) => JSON.parse(job.metaJson || "{}").scopeKey === scopeKey,
  );
}
export async function GET(req: Request) {
  try {
    const query = new URL(req.url).searchParams;
    const scope = await resolveScope(
      query.get("seriesId") || undefined,
      query.get("listId") || undefined,
    );
    const words = await db.vocabularyItem.findMany({
      where: { saved: true, ...(scope ? { id: { in: scope.ids } } : {}) },
      select: { id: true, detailsJson: true },
    });
    let outdated = 0;
    for (const word of words) {
      try {
        validateComplete(JSON.parse(word.detailsJson || "null"));
        if (
          (await contentMetadata(word.id))?.cardContentVersion !==
          CARD_CONTENT_VERSION
        )
          outdated++;
      } catch {
        outdated++;
      }
    }
    const job = await latestJob(scope?.key);
    return Response.json({
      outdated: scope ? words.length : outdated,
      job: job ? jobView(job) : null,
    });
  } catch (error) {
    return failure(error);
  }
}
async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        action: z.enum(["create", "advance", "pause", "resume", "retry"]),
        jobId: z.string().optional(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(250000).optional(),
        seriesId: z.string().optional(),
        listId: z.string().optional(),
      })
      .parse(await jsonBody(req));
    if (b.action === "create") {
      const scope = await resolveScope(b.seriesId, b.listId);
      const existing = await latestJob(scope?.key, true);
      return Response.json(
        jobView(
          existing ||
            (await createCardJob(
              "update",
              b.provider,
              undefined,
              undefined,
              scope,
            )),
        ),
      );
    }
    if (!b.jobId) throw new Error("Tâche manquante.");
    const job = await db.practiceSession.findUniqueOrThrow({
      where: { id: b.jobId },
    });
    if (job.kind !== "vocabulary_update_job")
      throw new Error("Tâche incompatible.");
    if (b.action === "advance" || b.action === "resume")
      return Response.json(
        await advanceCardJob(b.jobId, b.provider, b.response),
      );
    if (job.status === "processing")
      throw new Error("Attendez la fin de la fiche en cours.");
    if (b.action === "retry") {
      const queue = JSON.parse(job.questionsJson);
      for (const entry of queue)
        if (entry.state === "failed") {
          if (entry.error?.includes("a changé")) {
            delete entry.word;
            delete entry.revision;
            delete entry.originalJson;
          }
          entry.state = "pending";
          delete entry.error;
        }
      const meta = JSON.parse(job.metaJson!);
      meta.cursor = queue.findIndex(
        (e: { state: string }) => e.state === "pending",
      );
      if (meta.cursor < 0) meta.cursor = queue.length;
      return Response.json(
        jobView(
          await db.practiceSession.update({
            where: { id: job.id },
            data: {
              questionsJson: JSON.stringify(queue),
              metaJson: JSON.stringify(meta),
              status: "paused",
            },
          }),
        ),
      );
    }
    return Response.json(jobView(job));
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Vocabulaire", queuedPOST);
