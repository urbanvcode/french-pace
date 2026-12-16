// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ActivityPreparation } from "../activity-preparation";

const globalProgress = globalThis as typeof globalThis & { activityPreparationProgress?: Map<string, ActivityPreparation> };
const jobs = globalProgress.activityPreparationProgress ??= new Map();

export function updateActivityPreparation(requestId: string, patch: Partial<ActivityPreparation>) {
  const previous = jobs.get(requestId);
  const progress: ActivityPreparation = { stage: "queued", startedAt: Date.now(), ...previous, ...patch };
  jobs.set(requestId, progress);
  if (jobs.size > 200) {
    for (const [id, value] of jobs) {
      if (["ready", "failed"].includes(value.stage) && id !== requestId) jobs.delete(id);
      if (jobs.size <= 150) break;
    }
  }
  return progress;
}
export function activityPreparationSnapshot(requestId: string) { return jobs.get(requestId); }
