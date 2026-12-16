// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { after } from "next/server";
import { z } from "zod";
import {
  changeAIQueue,
  listAIQueueJobs,
  queueSettings,
  runAIQueue,
  setQueueAutoClose,
  setQueueChoices,
  setQueueConcurrency,
} from "@/lib/ai/request-queue";
import {
  changeWordAddJob,
  listWordAddJobs,
  moveWordAddJob,
  runWordAddQueue,
} from "@/lib/server/word-add-queue";
import { cleanUpFinishedJobs, cleanUpFinishedJobsNowAndThen, hideFinishedJobs } from "@/lib/server/job-cleanup";
import { JobNotQueued, moveQueuedJob } from "@/lib/generation/runner/jobs";
import { failure, jsonBody } from "@/lib/http";
import { JobApiError, actOnJob, listJobs, type JobAction } from "@/lib/generation/api/jobs";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const lexicalWarmup = globalThis as typeof globalThis & {
  frenchprepLexiconWarmup?: Promise<void>;
};
function start(request: Request) {
  const origin = new URL(request.url).origin;
  after(async () => {
    lexicalWarmup.frenchprepLexiconWarmup ??=
      import("@/lib/french-morphology").then((module) =>
        module.warmFrenchLexicon(),
      );
    await Promise.allSettled([
      runAIQueue(origin),
      runWordAddQueue(),
      lexicalWarmup.frenchprepLexiconWarmup,
    ]);
  });
}
const choicesInput = z
  .object({
    show: z.enum(["always", "job", "hidden"]),
    autoClose: z.boolean(),
    cleanup: z.enum(["1h", "1d", "7d", "never"]),
    notice: z.boolean(),
    tabTitle: z.boolean(),
  })
  .partial()
  .strict();
async function snapshot() {
  await cleanUpFinishedJobsNowAndThen();
  return {
    jobs: await listAIQueueJobs(),
    words: await listWordAddJobs(),
    // Staged generations, so the bar reads every kind of job from this one answer.
    staged: await listJobs(),
    settings: await queueSettings(),
  };
}
/** « Tout arrêter » and « Tout retirer » stop them, as they have no clear action. The shared
 * pause already reaches them, so only one paused by itself needs its own resume. */
async function changeAllStaged(action: string) {
  for (const job of await listJobs()) {
    if (["stop", "delete"].includes(action) && ["queued", "processing", "pausing", "paused"].includes(job.status))
      await actOnJob(job.id, "stop");
    else if (action === "resume" && job.status === "paused") await actOnJob(job.id, "resume");
  }
}
export async function GET(request: Request) {
  try {
    start(request);
    return Response.json(await snapshot());
  } catch (error) {
    return failure(error);
  }
}
export async function PATCH(request: Request) {
  try {
    const input = z
      .object({
        action: z.enum([
          "stop",
          "pause",
          "resume",
          "delete",
          "retry",
          "auto_close",
          "concurrency",
          "settings",
          "clear_finished",
          "hide",
          "run_next",
          "move_up",
        ]),
        id: z.string().optional(),
        ids: z.array(z.string()).max(500).optional(),
        target: z.enum(["word", "ai", "generation"]).optional(),
        enabled: z.boolean().optional(),
        maxConcurrent: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
        choices: choicesInput.optional(),
      })
      .parse(await jsonBody(request));
    if (input.action === "concurrency") {
      if (input.maxConcurrent === undefined)
        throw new Error("Nombre de requêtes manquant.");
      await setQueueConcurrency(input.maxConcurrent);
    } else if (input.action === "auto_close")
      await setQueueAutoClose(input.enabled ?? false);
    else if (input.action === "settings") {
      await setQueueChoices(input.choices ?? {});
      // A shorter time takes effect now, not at the next sweep.
      await cleanUpFinishedJobs();
    } else if (input.action === "clear_finished") await hideFinishedJobs(new Date());
    // Dismissing rows of the history: only finished jobs are hidden, nothing is stopped or deleted.
    else if (input.action === "hide") await hideFinishedJobs(new Date(), input.ids ?? (input.id ? [input.id] : []));
    else if (input.action === "run_next" || input.action === "move_up") {
      if (!input.id) throw new JobApiError(400, "Cette génération n’est pas précisée.");
      const how = input.action === "run_next" ? "next" : "up";
      await (input.target === "word" ? moveWordAddJob(input.id, how) : moveQueuedJob(input.id, how));
    } else if (input.id) {
      if (input.target === "generation") {
        if (input.action === "delete") throw new JobApiError(409, "Cette génération ne peut pas être retirée de la file.");
        await actOnJob(input.id, input.action as JobAction);
      } else if (input.target === "word")
        await changeWordAddJob(input.id, input.action);
      else await changeAIQueue(input.action, input.id);
    } else {
      await changeAIQueue(input.action);
      await changeAllStaged(input.action);
      const words = await listWordAddJobs();
      for (const job of words) {
        if (
          input.action === "delete" ||
          (input.action === "resume"
            ? job.status === "paused"
            : ["queued", "processing", "paused", "waiting_input"].includes(
                job.status,
              ))
        )
          await changeWordAddJob(job.id, input.action);
      }
    }
    start(request);
    return Response.json(await snapshot());
  } catch (error) {
    if (error instanceof JobApiError)
      return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof JobNotQueued)
      return Response.json({ error: "Seule une génération en attente peut changer de place." }, { status: 409 });
    return failure(error);
  }
}
