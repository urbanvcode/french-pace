// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useState } from "react";
import type { ActivityTask } from "./ActivityCard";

const endpoint = "/api/scheduled-activities/saved";

/** The saved versions: their tasks for « Activités enregistrées », and which versions are saved. */
export function useSavedActivities() {
  const [tasks, setTasks] = useState<ActivityTask[]>([]);
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(async () => {
    const response = await fetch(endpoint, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Impossible de charger les activités enregistrées.");
    setTasks(Array.isArray(data.tasks) ? data.tasks : []);
    setLoaded(true);
  }, []);
  useEffect(() => {
    void reload().catch(() => setLoaded(true));
  }, [reload]);
  const ids = new Set(tasks.map((task) => task.savedAttemptId).filter(Boolean) as string[]);
  const toggle = useCallback(
    async (attemptId: string, saved: boolean) => {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ attemptId, saved }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Enregistrement impossible.");
      await reload();
    },
    [reload],
  );
  return { tasks, ids, loaded, toggle };
}

/** The version a card or row stands for: the saved one, else the one in progress, else the last finished. */
export const versionOf = (task: ActivityTask) => task.savedAttemptId || task.resumeAttemptId || task.reportAttemptId || null;
