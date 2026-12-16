// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import type { JobStep } from "@/lib/job-steps";
import { JobNotQueued, movedOrder, moveQueuedJob } from "@/lib/generation/runner/jobs";
import { normalizeWord } from "@/lib/vocabulary";
import {
  withWordQueueOwner,
  changeOwnerAIJobs,
  endedOwnedAIRequests,
  queueSettings,
} from "@/lib/ai/request-queue";
import {
  changeEngineWord,
  dismissFinishedEngineWords,
  enqueueEngineWord,
  isEngineJob,
  listEngineWords,
  wordEngineOn,
} from "./word-engine-jobs";

export type WordAddRequest = {
  query: string;
  contextSentence: string;
  provider: string;
  response?: string;
};
export type WordAddJob = {
  id: string;
  word: string;
  status: string;
  createdAt: string;
  startedAt?: number;
  /** Set on an engine word; a word on its AI request takes these from the request. */
  runStartedAt?: number;
  endedAt?: string;
  steps?: JobStep[];
  queueRank?: number | null;
  prompt?: string;
  error?: string;
  saved?: { id: string; french: string };
};
type Meta = {
  /** Set only by « Lancer ensuite » or « Monter d’une place », and gone once it runs. */
  queueRank?: number;
  startedAt?: number;
  prompt?: string;
  error?: string;
  saved?: { id: string; french: string };
};
const kind = "word_add_queue";
const wordTasks = new Map<string, Promise<void>>();
const releaseWord = new Map<string, () => void>();
const leaseMs = 15 * 60_000;
const metadata = (raw: string | null): Meta => {
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
};
const view = (row: {
  id: string;
  status: string;
  createdAt: Date;
  questionsJson: string;
  metaJson: string | null;
  completedAt?: Date | null;
}): WordAddJob => ({
  id: row.id,
  word: (JSON.parse(row.questionsJson) as WordAddRequest).query,
  status: row.status,
  createdAt: row.createdAt.toISOString(),
  ...(row.completedAt ? { endedAt: row.completedAt.toISOString() } : {}),
  ...metadata(row.metaJson),
});
export async function listWordAddJobs() {
  const active = await db.practiceSession.findMany({
    where: { kind, status: "processing" },
  });
  if (active.some((row) => !wordTasks.has(row.id))) {
    const children = await endedOwnedAIRequests(active.map((row) => row.id));
    for (const row of active) {
      if (wordTasks.has(row.id)) continue;
      const child = children.find((item) => item.owner === row.id);
      if (!child) continue;
      const response = child;
      let result: { word?: { id: string; french: string }; prompt?: string } =
        {};
      try {
        result = JSON.parse(response.response || "{}");
      } catch {}
      await db.practiceSession.updateMany({
        where: { id: row.id, status: "processing", metaJson: row.metaJson },
        data: {
          status:
            child.status === "completed" && result.word?.id
              ? "completed"
              : child.status === "completed" && result.prompt
                ? "waiting_input"
                : "failed",
          metaJson: JSON.stringify(
            result.word?.id
              ? { saved: { id: result.word.id, french: result.word.french } }
              : result.prompt
                ? { prompt: result.prompt }
                : {
                    error:
                      response.error ||
                      "Préparation interrompue. Réessayez pour reprendre les étapes enregistrées.",
                  },
          ),
        },
      });
    }
  }
  const old = (
    await db.practiceSession.findMany({
      where: { kind, status: { notIn: ["dismissed", "cancelled"] } },
      orderBy: { createdAt: "asc" },
    })
  ).map(view);
  const engine: WordAddJob[] = await listEngineWords();
  return engine.length ? [...old, ...engine].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : old;
}
export async function enqueueWordAdd(input: WordAddRequest): Promise<WordAddJob> {
  if (wordEngineOn(input.provider, input.response)) return enqueueEngineWord(input);
  const reference = createHash("sha256")
    .update(
      JSON.stringify([
        normalizeWord(input.query),
        input.contextSentence.normalize("NFC").replace(/\s+/g, " ").trim(),
      ]),
    )
    .digest("hex");
  const id = `word-add-${reference}`;
  const row = await db.practiceSession.upsert({
    where: { id },
    create: {
      id,
      kind,
      reference,
      status: "queued",
      questionsJson: JSON.stringify(input),
    },
    update: {},
  });
  if (["dismissed", "cancelled"].includes(row.status)) {
    const saved = metadata(row.metaJson).saved;
    await db.practiceSession.updateMany({
      where: { id, status: row.status },
      data: {
        status: saved ? "completed" : "queued",
        questionsJson: JSON.stringify(input),
        metaJson: saved ? JSON.stringify({ saved }) : "{}",
      },
    });
    return view(await db.practiceSession.findUniqueOrThrow({ where: { id } }));
  }
  return view(row);
}
/** Moved words first, then by age. There are few, so this sorts in code. */
const inWordOrder = <T extends { metaJson: string | null }>(rows: T[]) =>
  rows
    .map((row, age) => ({ row, age, rank: metadata(row.metaJson).queueRank ?? Infinity }))
    .sort((a, b) => a.rank - b.rank || a.age - b.age)
    .map(({ row }) => row);

/** « Lancer ensuite » or « Monter d’une place » for a word, in its own pool. */
export async function moveWordAddJob(id: string, how: "next" | "up") {
  if (isEngineJob(id)) return moveQueuedJob(id, how);
  await db.$transaction(async (tx) => {
    const locked = await tx.practiceSession.updateMany({ where: { id, kind, status: "queued" }, data: { status: "queued" } });
    if (!locked.count) throw new JobNotQueued();
    const waiting = inWordOrder(await tx.practiceSession.findMany({ where: { kind, status: "queued" }, orderBy: { createdAt: "asc" } }));
    const order = movedOrder(waiting.map((row) => row.id), id, how);
    const reached = waiting.findIndex((row) => row.id === id);
    for (const [rank, wordId] of order.slice(0, reached + 1).entries()) {
      const row = waiting.find((other) => other.id === wordId)!;
      await tx.practiceSession.updateMany({
        where: { id: wordId, status: "queued" },
        data: { metaJson: JSON.stringify({ ...metadata(row.metaJson), queueRank: rank + 1 }) },
      });
    }
  });
}
export async function changeWordAddJob(
  id: string,
  action:
    | "retry"
    | "cancel"
    | "dismiss"
    | "respond"
    | "stop"
    | "pause"
    | "resume"
    | "delete",
  response?: string,
) {
  if (isEngineJob(id)) return changeEngineWord(id, action);
  const row = await db.practiceSession.findFirstOrThrow({
    where: { id, kind },
  });
  const seed: WordAddRequest = JSON.parse(row.questionsJson);
  if (["stop", "pause", "resume", "delete"].includes(action)) {
    if (action === "resume" && row.status !== "paused") return;
    if (action === "pause" && !["queued", "processing"].includes(row.status))
      return;
    if (
      action === "stop" &&
      !["queued", "processing", "paused", "waiting_input"].includes(row.status)
    )
      return;
    const status =
      action === "delete"
        ? "dismissed"
        : action === "stop"
          ? "stopped"
          : action === "pause"
            ? "paused"
            : "queued";
    await changeOwnerAIJobs(
      id,
      action as "stop" | "pause" | "resume" | "delete",
    );
    await db.practiceSession.updateMany({
      where: { id, status: row.status },
      data: { status },
    });
    if (["pause", "stop", "delete"].includes(action)) releaseWord.get(id)?.();
    return;
  }
  if (row.status === "processing")
    throw new Error(
      "La fiche est en préparation. Réduisez la file pour continuer à lire; le traitement reste actif.",
    );
  if (action === "cancel" && row.status !== "queued")
    throw new Error("Seule une fiche en attente peut être annulée.");
  if (action === "dismiss" && row.status === "queued")
    throw new Error("Annulez cette fiche en attente avant de la retirer.");
  if (
    action === "respond" &&
    (row.status !== "waiting_input" || !response?.trim())
  )
    throw new Error("Collez la réponse de l’IA pour cette fiche.");
  if (action === "retry" && !["failed", "stopped"].includes(row.status))
    throw new Error("Cette fiche n’a pas besoin d’être relancée.");
  if (action === "respond") seed.response = response;
  if (action === "retry") delete seed.response;
  if (action === "retry") await changeOwnerAIJobs(id, "retry");
  const status =
    action === "cancel"
      ? "cancelled"
      : action === "dismiss"
        ? "dismissed"
        : "queued";
  await db.practiceSession.updateMany({
    where: { id, status: row.status },
    data: {
      status,
      questionsJson: JSON.stringify(seed),
      ...(status === "queued" ? { metaJson: "{}" } : {}),
    },
  });
}
export async function dismissFinishedWordJobs() {
  await dismissFinishedEngineWords();
  await db.practiceSession.updateMany({
    where: { kind, status: { in: ["completed", "failed", "stopped"] } },
    data: { status: "dismissed" },
  });
}
let running: Promise<void> | null = null;
async function prepare(input: WordAddRequest) {
  const { POST } = await import("@/app/api/vocabulary/search/route");
  return POST(
    new Request("http://localhost/api/vocabulary/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...input, requireFullDetails: true }),
    }),
  );
}
export function runWordAddQueue(
  process: (input: WordAddRequest) => Promise<Response> = prepare,
) {
  if (running) return running;
  running = (async () => {
    const pending = new Set<Promise<void>>();
    while (true) {
      const config = await queueSettings();
      if (config.paused) break;
      const claimed = await db.$transaction(async (tx) => {
        const activeJobs = await tx.practiceSession.findMany({
          where: { kind, status: "processing" },
        });
        let activeCount = 0;
        for (const active of activeJobs) {
          if ((metadata(active.metaJson).startedAt || 0) + leaseMs > Date.now()) {
            activeCount++;
            continue;
          }
          await tx.practiceSession.update({
            where: { id: active.id },
            data: {
              status: "failed",
              metaJson: JSON.stringify({
                error:
                  "Préparation interrompue. Réessayez : les fiches déjà enregistrées seront retrouvées.",
              }),
            },
          });
        }
        if (activeCount >= config.maxConcurrent) return null;
        const waiting = await tx.practiceSession.findMany({
          where: {
            kind,
            status: "queued",
            id: { notIn: [...wordTasks.keys()] },
          },
          orderBy: { createdAt: "asc" },
        });
        const next = inWordOrder(waiting)[0];
        if (!next) return null;
        const claim = await tx.practiceSession.updateMany({
          where: { id: next.id, status: "queued" },
          data: {
            status: "processing",
            metaJson: JSON.stringify({ startedAt: Date.now() }),
          },
        });
        return claim.count ? next : null;
      });
      if (!claimed) {
        if (!pending.size) break;
        // New words and concurrency-setting changes can arrive while a card
        // is generating. Refill free slots without waiting for it to finish.
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            ...pending,
            new Promise<void>((resolve) => { timer = setTimeout(resolve, 250); }),
          ]);
        } finally {
          clearTimeout(timer);
        }
        continue;
      }
      const claimMeta = (
        await db.practiceSession.findUniqueOrThrow({
          where: { id: claimed.id },
        })
      ).metaJson;
      const detached = new Promise<void>((resolve) =>
        releaseWord.set(claimed.id, resolve),
      );
      const task = (async () => {
        try {
          const result = await withWordQueueOwner(claimed.id, () =>
            process(JSON.parse(claimed.questionsJson)),
          );
          const body = await result.json();
          if (!result.ok)
            throw new Error(body.error || "La fiche n’a pas pu être préparée.");
          if (!body.prompt && !body.word?.id)
            throw new Error("La fiche n’a pas été enregistrée.");
          await db.practiceSession.updateMany({
            where: {
              id: claimed.id,
              metaJson: claimMeta,
              status: { in: ["processing", "paused", "queued"] },
            },
            data: {
              status: body.prompt ? "waiting_input" : "completed",
              completedAt: body.prompt ? null : new Date(),
              metaJson: JSON.stringify(
                body.prompt
                  ? { prompt: body.prompt }
                  : { saved: { id: body.word.id, french: body.word.french } },
              ),
            },
          });
        } catch (error) {
          await db.practiceSession.updateMany({
            where: {
              id: claimed.id,
              metaJson: claimMeta,
              status: { in: ["processing", "paused", "queued"] },
            },
            data: {
              status: "failed",
              metaJson: JSON.stringify({
                error:
                  error instanceof Error
                    ? error.message
                    : "Préparation impossible.",
              }),
            },
          });
        }
      })().finally(() => {
        wordTasks.delete(claimed.id);
        releaseWord.delete(claimed.id);
      });
      wordTasks.set(claimed.id, task);
      const settled = Promise.race([task, detached]).finally(() => pending.delete(settled));
      pending.add(settled);
    }
    await Promise.all(pending);
  })().finally(() => {
    running = null;
  });
  return running;
}
