// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import "server-only";
import { appendFile, mkdir, readFile, rename, stat } from "node:fs/promises";
import os from "node:os";
import appPackage from "../../../package.json";
import { db } from "../db";
import {
  redact,
  type ProblemEntry,
  type ProblemFacts,
} from "../problem-report";
import { dataPath, installedDataDir } from "../runtime-paths";
import { localApiKey } from "./local-api-keys";

/** Kept small: one file of recent problems and one older one, nothing grows without end. */
const MAX_BYTES = 512 * 1024;
const logFile = () => dataPath("logs", "problems.jsonl");

/** Writes one problem to the local log, already redacted. Never throws: logging must not break the app. */
export async function logProblem(entry: Omit<ProblemEntry, "at">) {
  try {
    const file = logFile();
    await mkdir(dataPath("logs"), { recursive: true });
    const size = await stat(file)
      .then((s) => s.size)
      .catch(() => 0);
    if (size > MAX_BYTES) await rename(file, `${file}.1`).catch(() => {});
    const clean: ProblemEntry = {
      at: new Date().toISOString(),
      kind: entry.kind,
      where: redact(entry.where).slice(0, 200),
      message: redact(entry.message).slice(0, 1000),
      ...(entry.code ? { code: redact(entry.code).slice(0, 80) } : {}),
      ...(entry.details
        ? { details: redact(entry.details).slice(0, 2000) }
        : {}),
    };
    await appendFile(file, JSON.stringify(clean) + "\n", "utf8");
  } catch {
    // The report shows what was saved; a failed write only means one entry fewer.
  }
}

async function loggedProblems(since: number): Promise<ProblemEntry[]> {
  const text = await readFile(logFile(), "utf8").catch(() => "");
  return text
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as ProblemEntry];
      } catch {
        return [];
      }
    })
    .filter((e) => Date.parse(e.at) >= since);
}

type JobError = { code?: string; message?: string };
type Defect = { code?: string; message?: string; partKey?: string };

/** Failed AI jobs, from the job table: the recipe, provider, error and the failed steps' defects. */
async function failedGenerations(
  since: number,
  jobId?: string,
): Promise<ProblemEntry[]> {
  // The job the learner reported, else the recent failures (also when that id is not a job here).
  const chosen = jobId
    ? await db.generationJob.count({ where: { id: jobId } })
    : 0;
  if (!chosen) jobId = undefined;
  const jobs = await db.generationJob.findMany({
    where: jobId
      ? { id: jobId }
      : { status: "failed", updatedAt: { gte: new Date(since) } },
    orderBy: { updatedAt: "desc" },
    take: jobId ? 1 : 8,
    include: {
      parts: {
        where: { status: "failed" },
        select: { key: true, defectsJson: true, attempts: true },
      },
    },
  });
  return jobs.map((job) => {
    let error: JobError = {};
    let model = "";
    try {
      const telemetry = JSON.parse(job.telemetryJson) as {
        error?: JobError;
        model?: string;
      };
      error = telemetry.error ?? {};
      model = typeof telemetry.model === "string" ? telemetry.model : "";
    } catch {}
    const steps = job.parts.map((part) => {
      let defects: Defect[] = [];
      try {
        defects = JSON.parse(part.defectsJson) as Defect[];
      } catch {}
      const reasons = defects
        .slice(0, 4)
        .map((d) => `${d.code ?? "defect"}: ${d.message ?? ""}`.trim())
        .join(" | ");
      return `step ${part.key} (${part.attempts} attempt${part.attempts > 1 ? "s" : ""}) → ${reasons || "failed"}`;
    });
    return {
      at: job.updatedAt.toISOString(),
      kind: "generation" as const,
      where: `${job.recipe} v${job.version}`,
      ...(jobId ? { reported: true } : {}),
      code: error.code,
      message: error.message || "The generation failed.",
      details: [
        `fournisseur : ${job.provider}${model ? ` · modèle : ${model}` : ""}`,
        ...steps,
      ].join("\n"),
    };
  });
}

/** Everything a report needs, gathered now. Only names and errors: no learner text, no keys. */
export async function gatherProblemFacts({
  jobId,
}: { jobId?: string } = {}): Promise<ProblemFacts> {
  const since = Date.now() - 2 * 24 * 60 * 60 * 1000;
  const [logged, generations] = await Promise.all([
    loggedProblems(since),
    failedGenerations(since, jobId).catch(() => [] as ProblemEntry[]),
  ]);
  // The reported failure leads, whatever its age; then the newest.
  const entries = [...generations, ...logged]
    .sort((a, b) => Number(!!b.reported) - Number(!!a.reported) || Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 12);
  // The AI services actually used lately, by name only.
  const recent = await db.generationJob
    .findMany({
      where: { createdAt: { gte: new Date(since) } },
      distinct: ["provider"],
      select: { provider: true },
    })
    .catch(() => [] as { provider: string }[]);
  const ai = recent.map((r) => r.provider).sort();
  const voices = ["Edge (default)"];
  if (await localApiKey("ELEVENLABS_API_KEY").catch(() => ""))
    voices.push("ElevenLabs (own key)");
  return {
    version: appPackage.version,
    install: installedDataDir() ? "installed" : "source",
    platform: `${os.platform()} ${os.release()} ${os.arch()}`,
    node: process.versions.node,
    ai,
    voices,
    entries,
  };
}
