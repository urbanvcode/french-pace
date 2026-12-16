// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** What the learner chooses for the job list. No server code here: the panel reads the same. */
export type QueueShow = "always" | "job" | "hidden";
export type QueueCleanup = "1h" | "1d" | "7d" | "never";

export type QueueChoices = {
  show: QueueShow;
  /** Close by itself: the list goes once everything on it has finished. */
  autoClose: boolean;
  cleanup: QueueCleanup;
  notice: boolean;
  tabTitle: boolean;
};

export const QUEUE_CHOICES: QueueChoices = { show: "job", autoClose: false, cleanup: "7d", notice: true, tabTitle: true };

const HOUR = 3_600_000;
const AFTER: Record<Exclude<QueueCleanup, "never">, number> = { "1h": HOUR, "1d": 24 * HOUR, "7d": 7 * 24 * HOUR };
/** How long a finished job stays listed, or null when it stays until removed. */
export const cleanupAfterMs = (cleanup: QueueCleanup) => (cleanup === "never" ? null : AFTER[cleanup]);

/** Anything saved or answered that isn't a choice falls back to the default. */
export function readQueueChoices(saved: Partial<Record<keyof QueueChoices, unknown>> | undefined): QueueChoices {
  const show = saved?.show;
  const cleanup = saved?.cleanup;
  return {
    show: show === "always" || show === "hidden" || show === "job" ? show : QUEUE_CHOICES.show,
    cleanup: cleanup === "1h" || cleanup === "1d" || cleanup === "7d" || cleanup === "never" ? cleanup : QUEUE_CHOICES.cleanup,
    autoClose: typeof saved?.autoClose === "boolean" ? saved.autoClose : QUEUE_CHOICES.autoClose,
    notice: typeof saved?.notice === "boolean" ? saved.notice : QUEUE_CHOICES.notice,
    tabTitle: typeof saved?.tabTitle === "boolean" ? saved.tabTitle : QUEUE_CHOICES.tabTitle,
  };
}

/**
 * Whether the bar shows at all. Hidden still shows it while a job has failed or was stopped: that
 * waits on the learner, and the list is where Retry is.
 */
export function queueBarShows(choices: Pick<QueueChoices, "show" | "autoClose">, statuses: string[]) {
  if (choices.show === "always") return true;
  if (choices.show === "hidden") return statuses.some((status) => status === "failed" || status === "stopped");
  return statuses.length > 0 && !(choices.autoClose && statuses.every((status) => status === "completed"));
}
