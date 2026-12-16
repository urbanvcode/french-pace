// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { JobView } from "@/lib/generation/api/client";

/**
 * The words and the arithmetic behind the shared skill shell. No React and no CSS, so unit tests
 * can run it. Everything a learner reads here is plain French: no stage keys, providers, models,
 * statuses or error codes.
 */

/** A thing that is either ready to use or not yet: a stage of a job, or a part of a lesson. */
export type ShellPart = {
  id: string;
  label: string;
  status: "ready" | "missing";
};

/**
 * Learner names for the stage keys the generation recipes use, so the progress never shows
 * « document » or « assemble ». A caller can replace any of them with its own `labels`; a stage
 * this map doesn't know keeps the label the job itself reports (already learner-facing, per 4.4).
 */
export const learnerStageLabels: Record<string, string> = {
  source: "Lecture de la source",
  plan: "Préparation du plan",
  document: "Écriture du texte",
  documents: "Écriture des documents",
  questions: "Préparation des questions",
  task: "Préparation de la consigne",
  consigne: "Rédaction de la consigne",
  situation: "Mise en situation",
  turns: "Écriture des répliques",
  assemble: "Mise en forme",
};

type StageLike = Pick<JobView["stages"][number], "key" | "label" | "status">;

export const stageLabel = (
  stage: Pick<StageLike, "key" | "label">,
  labels: Record<string, string> = {},
) => labels[stage.key] ?? learnerStageLabels[stage.key] ?? stage.label;

export const stageSteps = (
  stages: StageLike[],
  labels: Record<string, string> = {},
) => stages.map((stage) => ({ id: stage.key, label: stageLabel(stage, labels) }));

/**
 * Where the work is: the step that is running, else the first one not done. Stages finish in
 * order, so this is also how many are done. A finished list returns its length.
 */
export function currentStageIndex(stages: StageLike[]) {
  const running = stages.findIndex((stage) => stage.status === "running");
  if (running >= 0) return running;
  const waiting = stages.findIndex((stage) => stage.status !== "done");
  return waiting < 0 ? stages.length : waiting;
}

/** Stages as parts: a done stage is ready, everything else is not ready yet. */
export const stageParts = (
  stages: StageLike[],
  labels: Record<string, string> = {},
): ShellPart[] =>
  stages.map((stage) => ({
    id: stage.key,
    label: stageLabel(stage, labels),
    status: stage.status === "done" ? "ready" : "missing",
  }));

export type PartialKind = "some" | "none" | "complete";

export function partialKind(parts: ShellPart[]): PartialKind {
  const ready = parts.filter((part) => part.status === "ready").length;
  if (ready === parts.length && parts.length > 0) return "complete";
  return ready > 0 ? "some" : "none";
}

/** What the heading and the note say, by how much is ready. */
export function partialCopy(parts: ShellPart[]) {
  const kind = partialKind(parts);
  if (kind === "some")
    return {
      title: "Une partie du travail est prête",
      note: "Ce qui est prêt est gardé. Vous pouvez réessayer le reste.",
    };
  if (kind === "none")
    return {
      title: "Rien n’est encore prêt",
      note: "Vous pouvez réessayer dans un instant.",
    };
  return { title: "Tout est prêt", note: "" };
}

/** The line under the title while a job runs or waits. */
export function progressNote(
  status: JobView["status"],
  /** Zero-based index of the step in progress, and how many steps there are. */
  step: number,
  total: number,
): string | undefined {
  if (status === "queued") return "En attente de son tour";
  if (status === "pausing") return "Mise en pause…";
  if (status === "paused") return "En pause. Reprenez quand vous voulez.";
  if (status === "processing" && total > 0)
    return `Étape ${Math.min(step + 1, total)} sur ${total}`;
  return undefined;
}

export const isRunning = (status: JobView["status"]) =>
  status === "queued" || status === "processing" || status === "pausing";
