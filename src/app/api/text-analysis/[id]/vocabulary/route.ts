// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { analysisInclude } from "@/lib/server/text-analysis";
import {
  vocabularyFromAnalysis,
  recommendedVocabulary,
  chunkResultSchema,
  type SourceSentence,
} from "@/lib/text-analysis";
import { normalizeWord } from "@/lib/vocabulary";
import { advanceCardJob, jobView, retryCardJob } from "@/lib/vocabulary-jobs";
import {
  advanceEngineJob,
  engineJobView,
  isEngineJob,
  readEngineJob,
  retryUpdateJob,
  startUpdateJob,
  wordEngineOn,
} from "@/lib/server/word-engine-jobs";
import { validateComplete, CARD_CONTENT_VERSION } from "@/lib/vocabulary-cards";
export const maxDuration = 300;
type Context = { params: Promise<{ id: string }> };
async function queuedPOST(req: Request, context: Context) {
  try {
    const body = z
      .object({
        action: z.enum(["preview", "create", "advance", "retry", "state"]),
        lemmas: z.array(z.string()).max(3000).optional(),
        provider: z.enum(providers),
        response: z.string().max(1500000).optional(),
      })
      .parse(await jsonBody(req));
    const record = await db.textAnalysis.findUniqueOrThrow({
      where: { id: (await context.params).id },
      include: analysisInclude,
    });
    if (["advance", "retry", "state"].includes(body.action)) {
      if (!record.vocabularyJobId)
        throw new Error("Aucune tâche de vocabulaire.");
      if (isEngineJob(record.vocabularyJobId)) {
        const id = record.vocabularyJobId;
        if (body.action === "advance") return Response.json(await advanceEngineJob(id));
        if (body.action === "retry") return Response.json(await engineJobView(await retryUpdateJob(id, body.provider)));
        return Response.json(await engineJobView(await readEngineJob(id)));
      }
      if (body.action === "advance")
        return Response.json(
          await advanceCardJob(
            record.vocabularyJobId,
            body.provider,
            body.response,
          ),
        );
      if (body.action === "retry")
        return Response.json(await retryCardJob(record.vocabularyJobId));
      return Response.json(
        jobView(
          await db.practiceSession.findUniqueOrThrow({
            where: { id: record.vocabularyJobId },
          }),
        ),
      );
    }
    const all = vocabularyFromAnalysis(record);
    const contexts = new Map<string, string>();
    for (const chunk of record.chunks)
      if (chunk.kind === "passage" && chunk.resultJson) {
        const sources: SourceSentence[] = JSON.parse(chunk.sourceJson);
        for (const sentence of chunkResultSchema.parse(
          JSON.parse(chunk.resultJson),
        ).sentences)
          for (const word of [
            ...sentence.words,
            ...sentence.features.flatMap((f) =>
              f.vocabulary ? [f.vocabulary] : [],
            ),
          ])
            if (!contexts.has(word.lemma))
              contexts.set(
                word.lemma,
                sources.find((s) => s.id === sentence.id)?.text || word.text,
              );
      }
    const words = body.lemmas
      ? all.filter((w) => body.lemmas!.includes(w.lemma))
      : recommendedVocabulary(record);
    if (!words.length) throw new Error("Choisissez au moins un mot analysé.");
    const existing = await db.vocabularyItem.findMany({
      where: {
        normalizedKey: { in: words.map((w) => normalizeWord(w.lemma)) },
      },
    });
    const complete = new Set(
      existing
        .filter((w) => {
          try {
            validateComplete(JSON.parse(w.detailsJson || "null"));
            return w.cardContentVersion === CARD_CONTENT_VERSION;
          } catch {
            return false;
          }
        })
        .map((w) => w.normalizedKey),
    );
    if (body.action === "preview")
      return Response.json({
        total: words.length,
        generate: words.filter((w) => !complete.has(normalizeWord(w.lemma)))
          .length,
      });
    if (isEngineJob(record.vocabularyJobId)) {
      if (!(await engineJobView(await readEngineJob(record.vocabularyJobId!))).ready)
        throw new Error(
          "Terminez ou reprenez la tâche de vocabulaire existante.",
        );
    } else if (record.vocabularyJobId) {
      const old = await db.practiceSession.findUnique({
        where: { id: record.vocabularyJobId },
      });
      if (old && !jobView(old).ready)
        throw new Error(
          "Terminez ou reprenez la tâche de vocabulaire existante.",
        );
    }
    const ids: string[] = [];
    const onEngine = wordEngineOn(body.provider, body.response);
    const job = await db.$transaction(
      async (tx) => {
        const claimed = await tx.textAnalysis.updateMany({
          where: {
            id: record.id,
            vocabularyJobId: record.vocabularyJobId,
            status: { not: "processing" },
          },
          data: { vocabularyJobId: crypto.randomUUID() },
        });
        if (!claimed.count)
          throw new Error(
            "Une autre tâche a commencé. Rechargez cette analyse.",
          );
        for (const word of words) {
          const item = await tx.vocabularyItem.upsert({
            where: { normalizedKey: normalizeWord(word.lemma) },
            update: { saved: true },
            create: {
              french: word.lemma,
              normalizedKey: normalizeWord(word.lemma),
              english: word.meaning.en,
              definitionFrench: word.meaning.fr,
              partOfSpeech: word.partOfSpeech,
              grammarFrench: word.role.fr,
              saved: true,
              contextSentence: contexts.get(word.lemma),
            },
          });
          if (!complete.has(item.normalizedKey)) ids.push(item.id);
        }
        if (onEngine) return null;
        const next = await tx.practiceSession.create({
          data: {
            kind: "vocabulary_update_job",
            status: ids.length ? "paused" : "complete",
            questionsJson: JSON.stringify(
              ids.map((id) => ({ id, state: "pending" })),
            ),
            metaJson: JSON.stringify({
              mode: "update",
              cursor: 0,
              provider: body.provider,
              scopeKey: `text-analysis:${record.id}`,
              force: false,
            }),
          },
        });
        await tx.textAnalysis.update({
          where: { id: record.id },
          data: { vocabularyJobId: next.id },
        });
        return next;
      },
      { timeout: 30000 },
    );
    if (!job) {
      // After the transaction: the job's writes can't wait inside one on this database.
      const labels = new Map(words.map((w) => [normalizeWord(w.lemma), w.lemma]));
      const rows = await db.vocabularyItem.findMany({ where: { id: { in: ids } }, select: { id: true, french: true, normalizedKey: true } });
      const items = ids.map((id) => {
        const row = rows.find((candidate) => candidate.id === id);
        return { id, label: row?.french ?? labels.get(row?.normalizedKey ?? "") ?? id };
      });
      const started = await startUpdateJob(items, false, `text-analysis:${record.id}`, body.provider);
      await db.textAnalysis.update({ where: { id: record.id }, data: { vocabularyJobId: started.id } });
      return Response.json(await engineJobView(started));
    }
    return Response.json(jobView(job));
  } catch (e) {
    return failure(e);
  }
}

const queued = withAIQueue("Analyse de texte", queuedPOST);
export async function POST(req: Request, context: Context) {
  try {
    const body = z.object({ action: z.string(), provider: z.string().optional(), response: z.string().optional() }).parse(await req.clone().json());
    const { id } = await context.params;
    const record = await db.textAnalysis.findUnique({ where: { id }, select: { vocabularyJobId: true } });
    if (isEngineJob(record?.vocabularyJobId) || (["create", "preview"].includes(body.action) && wordEngineOn(body.provider, body.response))) return queuedPOST(req, context);
  } catch {
    /* The handler reports a bad request itself. */
  }
  return queued(req, context);
}
