// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { JobSnapshot, JobTarget } from "@/lib/job-list";
import type { QueueChoices } from "@/lib/job-queue-settings";

export type QueueChange = { action: string; id?: string; ids?: string[]; target?: JobTarget; enabled?: boolean; choices?: Partial<QueueChoices> };

/** Every control of the job list goes through this one request, and its answer is the new list. */
export async function changeQueue(change: QueueChange): Promise<JobSnapshot> {
  const result = await fetch("/api/ai/queue", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(change),
  });
  const body = await result.json();
  if (!result.ok) throw new Error(body.error || "La file n’a pas pu être mise à jour.");
  return body;
}
