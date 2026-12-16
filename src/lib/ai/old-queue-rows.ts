// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { savedWordContextResult } from "@/lib/word-context-result";
import { displayedQueueLabel } from "./features";
import type { AIQueueJob, RequestAttempt, RequestSeed } from "./request-jobs";

/**
 * Rows from before Q.1, kept for reading: nothing runs them or makes new ones. The list still
 * shows them, the usage report reads them directly, and « Effacer » can hide them.
 */
const kind = "ai_request_queue";
type Meta = {
  label: string;
  provider?: string;
  startedAt?: number;
  error?: string;
  response?: string;
  responseStatus?: number;
  model?: string;
  reasoning?: string;
  href?: string;
  attempts?: RequestAttempt[];
  clearedFrom?: string;
  clearedAt?: string;
};
const parse = <T>(value: string | null): T => JSON.parse(value || "{}");
const unfinished = "Cette ancienne requête ne s’est pas terminée. Relancez l’opération qui l’a créée.";
/** A row caught mid-way can never go on, so it reads as what it now is, without being rewritten. */
const readStatus = (status: string) => (["completed", "failed", "stopped"].includes(status) ? status : "failed");

/**
 * The list, kept between the job bar's polls (every 1.8 s on every page). Speed pass (11 Nov): on
 * a learner's real data it parsed 241 rows and 7.9 MB of JSON on each poll, about 110 ms on the one
 * database connection. These rows only change by « Effacer » (`clearOldRows`, which drops this) or
 * by being deleted (a data reset), which the fingerprint sees: their count and ids, read from an
 * index in about a millisecond.
 */
let listed: { key: string; jobs: AIQueueJob[] } | undefined;
async function oldRowsKey() {
  const [row] = await db.$queryRaw<Array<{ n: bigint | number; ids: number | null }>>`
    SELECT count(*) AS n, total(rowid) AS ids FROM PracticeSession WHERE kind = ${kind}`;
  return `${row?.n ?? 0}:${row?.ids ?? 0}`;
}
export async function listOldRows(): Promise<AIQueueJob[]> {
  const key = await oldRowsKey();
  if (listed?.key !== key) listed = { key, jobs: await readOldRows() };
  return listed.jobs.map((job) => ({ ...job }));
}
async function readOldRows(): Promise<AIQueueJob[]> {
  const rows = await db.practiceSession.findMany({
    where: { kind, status: { not: "deleted" } },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((row) => {
    const { response, ...meta } = parse<Meta>(row.metaJson);
    const seed = parse<RequestSeed>(row.questionsJson);
    const status = readStatus(row.status);
    return {
      ...meta,
      label: displayedQueueLabel(meta.label),
      runStartedAt: meta.startedAt,
      ...(row.completedAt ? { endedAt: row.completedAt.toISOString() } : {}),
      // Context explanations are not vocabulary cards. Repair old generic links
      // while reading so already completed results also open in place.
      ...(seed.path === "/api/vocabulary/context" ? { href: undefined } : {}),
      ...(status === row.status ? {} : { error: meta.error ?? unfinished }),
      contextResult: status === "completed" ? savedWordContextResult(seed.path, seed.body, response) : undefined,
      archived: true,
      id: row.id,
      status,
      createdAt: row.createdAt.toISOString(),
      owner: seed.owner,
    };
  });
}

/** How old rows ended, so a word still waiting on one can end too. */
export async function endedOldRows() {
  const rows = await db.practiceSession.findMany({ where: { kind, status: { not: "deleted" } } });
  return rows.map((row) => {
    const meta = parse<Meta>(row.metaJson);
    const status = readStatus(row.status);
    return {
      owner: parse<RequestSeed>(row.questionsJson).owner,
      status,
      createdAt: row.createdAt,
      response: meta.response,
      error: meta.error ?? (status === row.status ? undefined : unfinished),
    };
  });
}

/** Finished rows that ended by `before`, for the list's own cleanup. */
export async function hideFinishedOldRows(before: Date, ids?: string[]) {
  const rows = await db.practiceSession.findMany({
    where: { kind, status: "completed", ...(ids ? { id: { in: ids } } : {}), OR: [{ completedAt: { lte: before } }, { completedAt: null, createdAt: { lte: before } }] },
    select: { id: true },
  });
  for (const row of rows) await clearOldRows(row.id);
}

/** « Effacer » hides a row and keeps what it was, as the usage report reads this history. */
export async function clearOldRows(id?: string) {
  listed = undefined;
  const rows = await db.practiceSession.findMany({
    where: { kind, ...(id ? { id } : {}), status: { not: "deleted" } },
  });
  for (const row of rows)
    await db.practiceSession.updateMany({
      where: { id: row.id, status: row.status },
      data: {
        status: "deleted",
        metaJson: JSON.stringify({
          ...parse<Meta>(row.metaJson),
          clearedFrom: row.status,
          clearedAt: new Date().toISOString(),
        }),
      },
    });
  // Again once written, so a poll that read the rows meanwhile isn't kept.
  listed = undefined;
}
