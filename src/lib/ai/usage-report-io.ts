// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Chunk 6.0: reading the sources of the usage report. The study app's database is opened
 * read only, and nothing here writes to it. Prompt and reply text is parsed in memory and
 * dropped; the returned records hold sizes, times, kinds and verdicts only.
 */
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  callFromBackgroundRow,
  callFromTelemetry,
  callsFromSavedReplies,
  normaliseRequest,
  percentile,
  shapeOfReply,
  sum,
  type CallRecord,
  type RawRequestRow,
  type RequestRecord,
  type SavedReply,
} from "./usage-report";
import type { GenerationCallRecord } from "./telemetry";

const parse = <T>(text: unknown): T | null => {
  try {
    return typeof text === "string" && text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
};

export type QueueSource = {
  rows: RequestRecord[];
  calls: CallRecord[];
  /** Learner-started activity jobs (the generate action of scheduled activities). */
  learnerJobs: { outcome: RequestRecord["outcome"]; seconds: number | null; calls: number }[];
  savedReplies: number;
  first: number;
  last: number;
};

/** Reads the queue rows and saved replies of a database, read only.
 * `until` (ms, inclusive) reproduces an earlier snapshot of a database that keeps growing. */
export function readQueueDatabase(file: string, options: { until?: number; since?: number } = {}): QueueSource {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const rowQuery = db.prepare(
      "SELECT id, status, createdAt, completedAt, questionsJson, metaJson FROM PracticeSession WHERE kind = 'ai_request_queue' AND createdAt >= ? AND createdAt <= ? ORDER BY createdAt",
    );
    const raw = rowQuery.all(options.since ?? 0, options.until ?? Number.MAX_SAFE_INTEGER) as {
      id: string;
      status: string;
      createdAt: number;
      completedAt: number | null;
      questionsJson: string;
      metaJson: string | null;
    }[];
    const ids = new Set(raw.map((r) => r.id));
    const replies = new Map<string, SavedReply[]>();
    let savedReplies = 0;
    // Since Q.1 a request is a job with one part. A database from before has no such table.
    const hasJobs = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'GenerationJob'").get();
    if (hasJobs) {
      const jobs = db
        .prepare(
          "SELECT j.id, j.status, j.createdAt, j.telemetryJson, p.timingsJson FROM GenerationJob j LEFT JOIN GenerationPart p ON p.jobId = j.id AND p.key = 'request' WHERE j.recipe IN ('ai-request', 'ai-direct') AND j.createdAt >= ? AND j.createdAt <= ?",
        )
        .all(options.since ?? 0, options.until ?? Number.MAX_SAFE_INTEGER) as {
        id: string;
        status: string;
        createdAt: number;
        telemetryJson: string;
        timingsJson: string | null;
      }[];
      for (const job of jobs) {
        const { input, error, finishedAt, ...meta } =
          parse<RawRequestRow["meta"] & { input?: unknown; error?: { message?: string }; finishedAt?: string }>(job.telemetryJson) ?? {};
        raw.push({
          id: job.id,
          status: job.status,
          createdAt: job.createdAt,
          completedAt: finishedAt ? Date.parse(finishedAt) : null,
          questionsJson: JSON.stringify(input ?? {}),
          metaJson: JSON.stringify({ ...meta, ...(error?.message ? { error: error.message } : {}) }),
        });
        ids.add(job.id);
        const saved = parse<{ checkpoints?: { output: string; at: number }[] }>(job.timingsJson)?.checkpoints ?? [];
        if (saved.length) replies.set(job.id, saved.map((reply) => ({ createdAt: reply.at, reference: job.id, shape: shapeOfReply(reply.output) })));
        savedReplies += saved.length;
      }
      raw.sort((a, b) => a.createdAt - b.createdAt);
    }
    for (const r of db
      .prepare("SELECT createdAt, reference, metaJson FROM PracticeSession WHERE kind = 'ai_queue_checkpoint'")
      .iterate() as Iterable<{ createdAt: number; reference: string | null; metaJson: string | null }>) {
      if (!r.reference || !ids.has(r.reference)) continue;
      const output = parse<{ output?: unknown }>(r.metaJson)?.output;
      savedReplies++;
      const list = replies.get(r.reference) ?? [];
      list.push({ createdAt: r.createdAt, reference: r.reference, shape: typeof output === "string" ? shapeOfReply(output) : "other" });
      replies.set(r.reference, list);
    }
    const rows: RequestRecord[] = [];
    const calls: CallRecord[] = [];
    const learnerJobs: QueueSource["learnerJobs"] = [];
    for (const r of raw) {
      const row: RawRequestRow = {
        createdAt: r.createdAt,
        completedAt: r.completedAt,
        status: r.status,
        seed: parse(r.questionsJson) ?? {},
        meta: parse(r.metaJson) ?? {},
      };
      const record = normaliseRequest(row);
      rows.push(record);
      const direct = callFromBackgroundRow(record);
      if (direct) calls.push(direct);
      const own = replies.get(r.id) ?? [];
      if (!record.background) {
        record.savedCalls = own.length;
        const fromReplies = callsFromSavedReplies(record, own);
        calls.push(...fromReplies);
        if (record.feature === "activity-generation") {
          // Only rows with an end time have a duration; a failed row without one is not counted.
          learnerJobs.push({
            outcome: record.outcome,
            seconds: record.durationSec,
            calls: own.length,
          });
        }
      }
    }
    return {
      rows,
      calls,
      learnerJobs,
      savedReplies,
      first: rows[0]?.createdAt ?? 0,
      last: rows.at(-1)?.createdAt ?? 0,
    };
  } finally {
    db.close();
  }
}

/** The gateway's call log and its rotated copy, oldest first. Lines that don't parse are skipped. */
export function readTelemetry(files: string[], options: { profile?: string } = {}) {
  const calls: CallRecord[] = [];
  let lines = 0;
  let skipped = 0;
  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      if (!line.trim()) continue;
      const record = parse<GenerationCallRecord>(line);
      if (!record || typeof record.at !== "string") {
        skipped++;
        continue;
      }
      lines++;
      // Lines from before 5.5 carry no profile; they belong to the one default profile.
      if (options.profile && (record.profile ?? "default") !== options.profile) continue;
      calls.push(callFromTelemetry(record));
    }
  }
  return { calls, lines, skipped };
}

/** Per-profile export or deletion of telemetry: keeps (or drops) the lines of one profile. */
export function filterTelemetryFile(file: string, profile: string, mode: "export" | "delete") {
  if (!fs.existsSync(file)) return { kept: 0, removed: 0, exported: [] as string[] };
  const lines = fs.readFileSync(file, "utf8").split("\n").filter((l) => l.trim());
  const mine = (line: string) => (parse<GenerationCallRecord>(line)?.profile ?? "default") === profile;
  const exported = lines.filter(mine);
  if (mode === "delete") {
    const kept = lines.filter((l) => !mine(l));
    fs.writeFileSync(file, kept.length ? `${kept.join("\n")}\n` : "");
    return { kept: kept.length, removed: exported.length, exported: [] as string[] };
  }
  return { kept: lines.length, removed: 0, exported };
}

export { percentile, sum };
