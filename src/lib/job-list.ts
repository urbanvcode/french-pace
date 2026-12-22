// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { AIQueueJob } from "@/lib/ai/request-queue";
import type { JobView } from "@/lib/generation/api/client";
import type { JobStep, JobStepState } from "@/lib/job-steps";
import { activityWords, subjectOfJob, type JobSubject } from "@/lib/job-subject";
import { skills } from "@/lib/skill-appearance";
import { serviceError } from "@/lib/service-error";
import type { WordAddJob } from "@/lib/server/word-add-queue";
import type { QueueChoices } from "@/lib/job-queue-settings";
import type { WordContextResult } from "@/lib/word-context-result";

/** Which control path an item's actions take on `/api/ai/queue`. */
export type JobTarget = "word" | "ai" | "generation";

export type JobListItem = {
  id: string;
  target: JobTarget;
  title: string;
  /** What sort of job it is, where its title doesn't say. */
  kind?: string;
  /** What it is about, for its icon. */
  subject?: JobSubject;
  /** An activity's job in plain words: what the AI is doing now, and what is there at the end. */
  doing?: string;
  ready?: string;
  status: string;
  /** The step it's on, such as « Rédaction · 2 sur 4 ». */
  progress?: string;
  /** Only the steps its code has really reported. */
  steps?: JobStep[];
  /** For the time so far, in milliseconds. A job that hasn't reached a worker has no start. */
  startedAt?: number;
  endedAt?: number;
  error?: string;
  href?: string;
  contextResult?: WordContextResult;
  prompt?: string;
  createdAt?: string;
  /** A row from before Q.1, which can only be read and cleared. */
  archived?: boolean;
  /** Its place among queued jobs of its own pool, from 1, and how many are in that pool. */
  place?: number;
  placeOf?: number;
  queueRank?: number | null;
};

/** What `/api/ai/queue` answers: every kind of job in the app, from one request. */
export type JobSnapshot = {
  jobs: AIQueueJob[];
  words: WordAddJob[];
  /** Left out by older mocks and replies. */
  staged?: JobView[];
  /** Older mocks and replies leave the choices out: read them with `readQueueChoices`. */
  settings: { paused: boolean; autoClose: boolean } & Partial<QueueChoices>;
};

const time = (value: string | number | undefined) => {
  if (value === undefined) return undefined;
  const at = typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(at) ? at : undefined;
};
/** Left out rather than set to nothing, so a row carries only what it has. */
const timing = (startedAt: string | number | undefined, endedAt: string | number | undefined) => {
  const start = time(startedAt);
  const end = time(endedAt);
  return {
    ...(start === undefined ? {} : { startedAt: start }),
    ...(start !== undefined && end !== undefined ? { endedAt: end } : {}),
  };
};

/** The step line of a job. A count only when the steps ahead are known. */
function stepLine(steps: JobStep[] | undefined) {
  const current = steps?.find((step) => step.state === "running" || step.state === "failed");
  if (!steps || !current) return undefined;
  return steps.some((step) => step.state === "todo")
    ? `${current.label} · ${steps.indexOf(current) + 1} sur ${steps.length}`
    : current.label;
}
const stepFields = (steps: JobStep[] | undefined) => {
  const progress = stepLine(steps);
  return { ...(steps ? { steps } : {}), ...(progress ? { progress } : {}) };
};

/** An activity's line: its competence, a sentence on what the AI is doing, and how far it is. */
function activityFields(job: AIQueueJob) {
  if (!job.activity) return {};
  const steps = job.steps ?? [];
  const at = steps.findIndex((step) => step.state === "running");
  return {
    kind: skills[job.activity.skill].label,
    ...activityWords(job.activity.work, steps[at]?.label),
    ...(at >= 0 ? { progress: `Étape ${at + 1} sur ${steps.length}` } : {}),
  };
}

const STAGE_STATE: Record<string, JobStepState> = { pending: "todo", running: "running", done: "done", failed: "failed" };

/** The one list the job bar shows. A word's AI request shows as the word, not as its own row, and
 * a job with an owner is that owner's: the tutor's own turn never reaches the list. */
export function jobListItems({ jobs, words, staged = [] }: JobSnapshot): JobListItem[] {
  const items: JobListItem[] = words.map((word) => {
    const child = [...jobs]
      .reverse()
      .find((job) => job.owner === word.id && !["deleted", "completed"].includes(job.status));
    return {
      id: word.id,
      target: "word",
      title: word.saved?.french || word.word,
      kind: "Mot",
      subject: "vocabulary",
      status: word.status === "processing" && child ? child.status : word.status,
      createdAt: word.createdAt,
      error: word.error || child?.error,
      prompt: word.prompt,
      queueRank: word.queueRank ?? null,
      ...stepFields(word.steps ?? child?.steps),
      ...timing(word.runStartedAt ?? word.startedAt ?? child?.runStartedAt, word.endedAt),
      href: word.saved
        ? `/vocabulary?mode=dictionary&view=collection&open=${encodeURIComponent(word.saved.id)}`
        : undefined,
    };
  });
  for (const job of jobs) {
    // Child jobs belonging to removed word cards stay hidden with their owner.
    if (job.owner) continue;
    items.push({
      id: job.id,
      target: "ai",
      title: job.label,
      status: job.status,
      createdAt: job.createdAt,
      error: job.error,
      href: job.href,
      contextResult: job.contextResult,
      queueRank: job.queueRank ?? null,
      ...(job.subject ? { subject: job.subject } : {}),
      ...stepFields(job.steps),
      ...activityFields(job),
      ...timing(job.runStartedAt ?? job.startedAt, job.endedAt),
      ...(job.archived ? { archived: true } : {}),
    });
  }
  for (const job of staged) {
    const done = job.stages.filter((stage) => stage.status === "done").length;
    const current = job.stages.find((stage) => stage.status === "running");
    const count = `${done} sur ${job.stages.length}`;
    items.push({
      id: job.id,
      target: "generation",
      title: job.title,
      subject: subjectOfJob({ feature: job.recipe }),
      status: job.status,
      createdAt: job.createdAt ?? job.updatedAt,
      queueRank: job.queueRank ?? null,
      error: job.error?.message,
      progress: current ? `${current.label} · ${count}` : job.status === "processing" ? count : undefined,
      steps: job.stages.map((stage) => ({ label: stage.label, state: STAGE_STATE[stage.status] })),
      ...timing(job.startedAt, ["completed", "failed", "stopped"].includes(job.status) ? job.updatedAt : undefined),
    });
  }
  return withPlaces(items);
}

/** The three pools have their own slots: engine jobs and word rows, AI requests, staged jobs. */
const poolOf = (item: JobListItem) => (item.target === "word" ? (item.id.startsWith("job-") ? "engine-word" : "word") : item.target);
const inQueueOrder = (a: JobListItem, b: JobListItem) =>
  (a.queueRank ?? Infinity) - (b.queueRank ?? Infinity) || (time(a.createdAt) ?? 0) - (time(b.createdAt) ?? 0);
function withPlaces(items: JobListItem[]) {
  const queued = items.filter((item) => item.status === "queued");
  for (const pool of new Set(queued.map(poolOf))) {
    const line = queued.filter((item) => poolOf(item) === pool).sort(inQueueOrder);
    line.forEach((item, index) => {
      item.place = index + 1;
      item.placeOf = line.length;
    });
  }
  return items;
}

/** A learner-facing sentence only. The original text is in Réglages > Diagnostic. */
export function jobReason(message: string): string {
  // Checks speak to the AI: field names and lists of codes are never for the learner.
  if (/série invalide ou incomplète|Relecture Studio|JSON invalide|n’a pas pu être validée après \d+ essais|Invalid (?:option|input)|expected one of/u.test(message))
    return "Le contenu n’a pas passé toutes les vérifications. Réessayez : la génération reprend à l’étape qui a échoué.";
  if (/Cannot read properties of undefined \(reading '(?:get|set)'\)/.test(message))
    return "Préparation interrompue pendant une mise à jour. Vous pouvez réessayer.";
  return serviceError(message);
}

/** Joins a time's parts with no-break spaces, so a narrow line never leaves a « s » on its own. */
export const keepTogether = (...parts: (string | number)[]) => parts.join("\u00a0");

/** « 12 s », « 1 min 12 s », « 1 h 02 min », held together. */
export function formatElapsed(ms: number) {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return keepTogether(seconds, "s");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return keepTogether(minutes, "min", String(seconds % 60).padStart(2, "0"), "s");
  return keepTogether(Math.floor(minutes / 60), "h", String(minutes % 60).padStart(2, "0"), "min");
}

/** The time so far, in words: nothing until it has started. */
export function elapsedLine(job: Pick<JobListItem, "status" | "startedAt" | "endedAt">, now: number) {
  if (job.startedAt === undefined) return undefined;
  const spent = formatElapsed((job.endedAt ?? now) - job.startedAt);
  if (job.status === "completed") return `Terminé en ${spent}`;
  if (job.endedAt !== undefined) return `Arrêté après ${spent}`;
  return ["processing", "pausing", "paused", "waiting_input"].includes(job.status) ? `${spent} jusqu’ici` : undefined;
}

/** When a finished job ended, or as near as is known. */
const endOf = (job: Pick<JobListItem, "endedAt" | "createdAt">) => job.endedAt ?? time(job.createdAt);
/** A job just ended stays with what's running for a moment, then lives in the history. */
export const RECENT_MS = 10 * 60_000;
export const justFinished = (job: Pick<JobListItem, "endedAt" | "createdAt">, now: number) => {
  const end = endOf(job);
  return end === undefined || now - end < RECENT_MS;
};
export const newestFirst = (a: Pick<JobListItem, "endedAt" | "createdAt">, b: Pick<JobListItem, "endedAt" | "createdAt">) =>
  (endOf(b) ?? 0) - (endOf(a) ?? 0);
/** « à l’instant », « il y a 4 min », « il y a 2 h », « hier », « il y a 3 jours ». */
export function endedAgo(job: Pick<JobListItem, "endedAt" | "createdAt">, now: number) {
  const end = endOf(job);
  if (end === undefined) return undefined;
  const minutes = Math.floor((now - end) / 60_000);
  if (minutes < 1) return "à l’instant";
  if (minutes < 60) return `il y a ${keepTogether(minutes, "min")}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${keepTogether(hours, "h")}`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "hier" : `il y a ${keepTogether(days, "jours")}`;
}

/** How far along it is, from 0 to 1, for the ring. Unknown steps show a quarter, as before. */
export function jobProgress(job: Pick<JobListItem, "steps" | "progress"> | undefined) {
  if (job?.steps?.length) return job.steps.filter((step) => step.state === "done").length / job.steps.length;
  const steps = job?.progress?.match(/(\d+) sur (\d+)/u);
  return steps ? Number(steps[1]) / Number(steps[2]) : 0.25;
}
