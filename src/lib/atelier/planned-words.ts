// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Activity } from "@/lib/schedule/planner";

/**
 * The words a vocabulary atelier must teach. An on-demand activity keeps its topic in focusItems:
 * that is the theme, never a word (a whole phrase taken as a « word » fails every check).
 */
export function plannedWords(activity: Pick<Activity, "brief" | "focusItems" | "customTopic">) {
  return [...(activity.brief?.targets.words || []), ...(activity.focusItems || [])].filter(
    (word) => word !== activity.customTopic,
  );
}
