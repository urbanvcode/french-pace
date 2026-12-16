// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { ASSEMBLE_KEY, readGenerationResult, type Defect } from "../engine";
import { changeGenerationJob, enqueueGenerationJob, readTelemetry } from "../runner/jobs";
import { OWNER, apiRecipes, ensureWorkers, type ApiRecipe } from "./recipes";

export type StageStatus = "pending" | "running" | "done" | "failed";
export type JobStatus = "queued" | "processing" | "pausing" | "paused" | "completed" | "failed" | "stopped";
export type JobView = {
  id: string;
  recipe: string;
  title: string;
  status: JobStatus;
  stages: { key: string; label: string; status: StageStatus }[];
  /** Output of the stages that are done, by stage key, before the job has finished. */
  partial: Record<string, unknown>;
  /** Set once the job has completed. */
  result: unknown;
  /** A learner-facing sentence. Never the raw error, and never a provider or model. */
  error: { code: string; message: string } | null;
  updatedAt: string;
  /** When its first part began. Absent while it waits. */
  startedAt?: string;
  createdAt?: string;
  queueRank?: number | null;
};

/** The jobs a client can see are the ones the API owns. */
export class JobApiError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) {
    super(message);
  }
}

const JOB_ERRORS: Record<string, string> = {
  deadline: "La génération a pris trop de temps. Réessayez : le travail déjà validé est conservé.",
  too_many_restarts: "La génération s’est interrompue trop de fois. Réessayez : le travail déjà validé est conservé.",
  turn_wait_limit: "Le service d’IA est resté occupé trop longtemps. Réessayez : le travail déjà validé est conservé.",
  unknown_recipe: "Cette génération n’est plus disponible.",
};
const GENERIC_ERROR = "La génération n’a pas abouti. Réessayez : le travail déjà validé est conservé.";
/** Maps whatever the runner saved to one of a few fixed sentences. */
export function publicError(telemetry: { error?: { code: string } }) {
  if (!telemetry.error) return null;
  const code = telemetry.error.code in JOB_ERRORS ? telemetry.error.code : "failed";
  return { code, message: JOB_ERRORS[code] ?? GENERIC_ERROR };
}

const TERMINAL = ["completed", "failed", "stopped"];
type PartRow = { key: string; status: string; outputJson: string | null; defectsJson: string; createdAt?: Date };
type Saved = { ok?: boolean; value?: unknown; defects?: Defect[] };

const hasCritical = (defects: { severity?: string }[]) => defects.some((defect) => defect.severity === "critical");
const safeJson = <T,>(text: string | null, fallback: T): T => {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
};

/** Rows are one per try: `key`, `key~r1`, `key~r2`, and `key/0` for split slices. */
function familyOf(rows: PartRow[], key: string) {
  const own = rows.filter((row) => row.key === key || row.key.startsWith(`${key}~`) || row.key.startsWith(`${key}/`));
  const repair = (row: PartRow) => Number(/^[^~]*~r(\d+)$/u.exec(row.key)?.[1] ?? 0);
  const tries = own.filter((row) => !row.key.includes("/") && !/~a/u.test(row.key)).sort((a, b) => repair(b) - repair(a));
  return { own, latest: tries[0] };
}

export function describeJob(
  row: { id: string; recipe: string; status: string; telemetryJson: string; updatedAt: Date; createdAt?: Date; queueRank?: number | null },
  parts: PartRow[],
  recipe: ApiRecipe,
  result: unknown,
): JobView {
  const telemetry = readTelemetry(row.telemetryJson);
  const input = (telemetry.input ?? {}) as { label?: string };
  const completed = row.status === "completed";
  const partial: Record<string, unknown> = {};
  const firstPart = parts.flatMap((part) => (part.createdAt ? [part.createdAt.getTime()] : []));
  const stages = recipe.stages.map(({ key, label }) => {
    const { own, latest } = familyOf(parts, key);
    let status: StageStatus = "pending";
    if (completed) status = "done";
    else if (own.some((part) => part.status === "running")) status = "running";
    else if (latest?.status === "completed") {
      // A finished try can still hold a critical defect; that is a failure, not output.
      const critical = hasCritical(safeJson<Defect[]>(latest.defectsJson, []));
      const saved = safeJson<Saved>(latest.outputJson, {});
      const unusable = critical || saved.ok === false || hasCritical(saved.defects ?? []);
      status = unusable ? "failed" : "done";
      if (!unusable && key !== ASSEMBLE_KEY && saved.value !== undefined) partial[key] = saved.value;
    } else if (own.some((part) => part.status === "failed")) status = "failed";
    return { key, label, status };
  });
  return {
    id: row.id,
    recipe: row.recipe,
    title: recipe.title(input),
    status: row.status as JobStatus,
    stages,
    partial: completed ? {} : partial,
    result: completed ? result : null,
    error: row.status === "failed" ? publicError(telemetry) : null,
    updatedAt: row.updatedAt.toISOString(),
    ...(row.createdAt ? { createdAt: row.createdAt.toISOString() } : {}),
    queueRank: row.queueRank ?? null,
    ...(firstPart.length ? { startedAt: new Date(Math.min(...firstPart)).toISOString() } : {}),
  };
}

async function viewOf(row: { id: string; recipe: string; status: string; telemetryJson: string; updatedAt: Date; createdAt?: Date; queueRank?: number | null }, recipe: ApiRecipe) {
  const parts = await db.generationPart.findMany({
    where: { jobId: row.id },
    select: { key: true, status: true, outputJson: true, defectsJson: true, createdAt: true },
  });
  const result = row.status === "completed" ? ((await readGenerationResult(row.id))?.value ?? null) : null;
  return describeJob(row, parts, recipe, result);
}

export async function startJob(recipeName: string, input: unknown) {
  const recipes = apiRecipes();
  // Own-property check, so names like "constructor" aren't recipes.
  if (!Object.hasOwn(recipes, recipeName)) throw new JobApiError(400, "Génération inconnue.");
  const recipe = recipes[recipeName];
  const parsed = recipe.input.safeParse(input ?? {});
  if (!parsed.success) throw new JobApiError(400, "Les paramètres de cette génération sont invalides.");
  await ensureWorkers();
  const id = await enqueueGenerationJob({ owner: OWNER, recipe: recipeName, provider: "none", input: parsed.data });
  const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
  return viewOf(row, recipe);
}

export async function getJob(id: string) {
  const row = await db.generationJob.findFirst({ where: { id, owner: OWNER } });
  const recipe = row && Object.hasOwn(apiRecipes(), row.recipe) ? apiRecipes()[row.recipe] : null;
  if (!row || !recipe) throw new JobApiError(404, "Cette génération n’existe plus.");
  return viewOf(row, recipe);
}

/** Unfinished jobs, plus ones that ended in the last few minutes. */
export async function listJobs(recentMs = 10 * 60_000) {
  const recipes = apiRecipes();
  // The bar asks every couple of seconds; with nothing startable there is nothing to read.
  if (!Object.keys(recipes).length) return [];
  const rows = await db.generationJob.findMany({
    where: {
      owner: OWNER,
      recipe: { in: Object.keys(recipes) },
      OR: [{ status: { notIn: TERMINAL } }, { updatedAt: { gt: new Date(Date.now() - recentMs) } }],
    },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  return Promise.all(rows.map((row) => viewOf(row, recipes[row.recipe])));
}

export type JobAction = "retry" | "stop" | "pause" | "resume";
const ALLOWED: Record<JobAction, string[]> = {
  retry: ["failed", "stopped"],
  stop: ["queued", "processing", "pausing", "paused"],
  pause: ["queued", "processing"],
  resume: ["paused", "pausing"],
};

export async function actOnJob(id: string, action: JobAction) {
  const before = await getJob(id);
  if (!ALLOWED[action].includes(before.status))
    throw new JobApiError(409, "Cette action n’est pas possible dans l’état actuel de la génération.");
  if (action === "retry") await ensureWorkers();
  await changeGenerationJob(action, id);
  return getJob(id);
}
