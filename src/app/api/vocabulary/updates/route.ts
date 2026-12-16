// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { createCardJob, advanceCardJob, jobView } from "@/lib/vocabulary-jobs";
import {
  advanceEngineJob,
  engineJobView,
  isEngineJob,
  latestUpdateJob,
  pauseEngineJob,
  readEngineJob,
  retryUpdateJob,
  startUpdateJob,
  wordEngineOn,
} from "@/lib/server/word-engine-jobs";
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
/** The newest job of a scope, on either path. An old row stays readable and can still finish. */
async function latestView(scopeKey?: string) {
  const [old, engine] = await Promise.all([latestJob(scopeKey), latestUpdateJob(scopeKey)]);
  if (engine && (!old || engine.createdAt >= old.createdAt)) return engineJobView(engine);
  return old ? jobView(old) : null;
}
/** What the old job queued for this scope, in the same order. */
async function itemsToUpdate(scope?: { ids: string[] }) {
  const items = await db.vocabularyItem.findMany({
    where: { saved: true, ...(scope ? { id: { in: scope.ids } } : {}) },
    orderBy: { createdAt: "asc" },
    select: { id: true, french: true, detailsJson: true },
  });
  const wanted: { id: string; label: string }[] = [];
  for (const item of items) {
    let current = false;
    try {
      validateComplete(JSON.parse(item.detailsJson || "null"));
      current = (await contentMetadata(item.id))?.cardContentVersion === CARD_CONTENT_VERSION;
    } catch {}
    if (scope || !current) wanted.push({ id: item.id, label: item.french });
  }
  return wanted;
}
/** The job runs on its own, so these calls only read it and never enter the AI queue. */
async function enginePOST(b: z.infer<typeof bodySchema>) {
  if (b.action === "create") {
    const scope = await resolveScope(b.seriesId, b.listId);
    const active = await latestUpdateJob(scope?.key, true);
    return Response.json(await engineJobView(active ?? (await startUpdateJob(await itemsToUpdate(scope), !!scope, scope?.key, b.provider))));
  }
  if (!b.jobId) throw new Error("Tâche manquante.");
  if (b.action === "pause") return Response.json(await pauseEngineJob(b.jobId));
  if (b.action === "retry") return Response.json(await engineJobView(await retryUpdateJob(b.jobId, b.provider)));
  if (b.action === "advance" || b.action === "resume") return Response.json(await advanceEngineJob(b.jobId));
  return Response.json(await engineJobView(await readEngineJob(b.jobId)));
}
const bodySchema = z.object({
  action: z.enum(["create", "advance", "pause", "resume", "retry"]),
  jobId: z.string().optional(),
  provider: z.enum(providers).default("manual"),
  response: z.string().max(250000).optional(),
  seriesId: z.string().optional(),
  listId: z.string().optional(),
});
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
    // Speed (12.9 follow-up): a series or list reports all its words, so it only counts them; the
    // whole dictionary reads each word's version with its row instead of one query per word.
    if (scope)
      return Response.json({
        outdated: await db.vocabularyItem.count({
          where: { saved: true, id: { in: scope.ids } },
        }),
        job: await latestView(scope.key),
      });
    const words = await db.vocabularyItem.findMany({
      where: { saved: true },
      select: { id: true, detailsJson: true, cardContentVersion: true },
    });
    let outdated = 0;
    for (const word of words) {
      try {
        validateComplete(JSON.parse(word.detailsJson || "null"));
        if (word.cardContentVersion !== CARD_CONTENT_VERSION) outdated++;
      } catch {
        outdated++;
      }
    }
    return Response.json({ outdated, job: await latestView() });
  } catch (error) {
    return failure(error);
  }
}
async function queuedPOST(req: Request) {
  try {
    const b = bodySchema.parse(await jsonBody(req));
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

const queued = withAIQueue("Vocabulaire", queuedPOST);
export async function POST(req: Request) {
  try {
    const b = bodySchema.parse(await jsonBody(req.clone()));
    if (isEngineJob(b.jobId) || (b.action === "create" && wordEngineOn(b.provider, b.response))) return await enginePOST(b);
  } catch (error) {
    return failure(error);
  }
  return queued(req);
}
