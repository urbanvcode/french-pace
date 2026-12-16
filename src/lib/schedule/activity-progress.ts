// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";

export type PlannerProgress = {
  startedAt: string;
  href?: string;
  resumeAttemptId?: string;
  /** Prepared in advance and not yet started: opens directly, shows as new. */
  preparedAttemptId?: string;
};
type ProgressMap = Record<string, PlannerProgress>;
const eventName = "frenchprep:planner-progress";
const keyFor = (scheduleId: string) =>
  `frenchprep:planner-progress:${scheduleId}`;
const requests = new Map<string, Promise<ProgressMap>>();

export function readPlannerProgress(scheduleId: string): ProgressMap {
  try {
    const value = JSON.parse(localStorage.getItem(keyFor(scheduleId)) || "{}");
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : {};
  } catch {
    return {};
  }
}

export function rememberPlannerActivity(
  scheduleId: string,
  activityId: string,
  href?: string,
) {
  if (!scheduleId || !activityId) return;
  try {
    const progress = readPlannerProgress(scheduleId);
    progress[activityId] = {
      ...progress[activityId],
      startedAt: progress[activityId]?.startedAt || new Date().toISOString(),
      ...(href?.startsWith("/") && !href.startsWith("//") ? { href } : {}),
    };
    localStorage.setItem(keyFor(scheduleId), JSON.stringify(progress));
    window.dispatchEvent(new Event(eventName));
  } catch {
    /* Server-backed attempts remain resumable if browser storage is unavailable. */
  }
}

export function usePlannerProgress(scheduleId?: string) {
  const [progress, setProgress] = useState<ProgressMap>({});
  useEffect(() => {
    if (!scheduleId) return;
    let live = true;
    let server: ProgressMap = {};
    const update = () => {
      if (live) setProgress({ ...readPlannerProgress(scheduleId), ...server });
    };
    const refresh = () => {
      update();
      let request = requests.get(scheduleId);
      if (!request) {
        request = fetch(
          `/api/scheduled-activities?schedule=${encodeURIComponent(scheduleId)}`,
          { cache: "no-store" },
        ).then(async (response) => {
          if (!response.ok) throw new Error("Unable to load activity progress");
          const { tasks = [] } = await response.json();
          const result: ProgressMap = {};
          for (const task of tasks)
            if (task.resumeAttemptId)
              result[task.activity.id] = {
                startedAt: task.lastAttemptedAt || "",
                resumeAttemptId: task.resumeAttemptId,
              };
            else if (task.preparedAttemptId)
              result[task.activity.id] = {
                startedAt: "",
                preparedAttemptId: task.preparedAttemptId,
              };
          return result;
        });
        requests.set(scheduleId, request);
        void request.finally(() => requests.delete(scheduleId)).catch(() => {});
      }
      void request
        .then((result) => {
          server = result;
          update();
        })
        .catch(() => {});
    };
    const visibility = () => {
      if (!document.hidden) refresh();
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener(eventName, update);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener(eventName, update);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [scheduleId]);
  return progress;
}
