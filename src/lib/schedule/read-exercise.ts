// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { fairGaps } from "@/lib/atelier/fair-gaps";
import { activityExerciseSchema, type ActivityExercise } from "./activity-content";

export const EXERCISE_SCHEMA_VERSION = 1;
export const unreadableExerciseMessage = "Cette activité ne peut plus être ouverte. Recréez-la pour continuer.";

export type ExerciseRead =
  | { status: "readable"; exercise: ActivityExercise }
  | { status: "unreadable"; reason: "empty" | "json" | "shape" | "version" };

/** Saved content needs a usable shape, not today's authoring quality rules.
 * Never use this reader to approve a newly generated draft.
 * Missing versions identify rows saved before versioning was introduced.
 */
export function readExercise(row: { generatedJson: string; schemaVersion?: number | null }): ExerciseRead {
  if (row.schemaVersion != null && ![0, EXERCISE_SCHEMA_VERSION].includes(row.schemaVersion))
    return { status: "unreadable", reason: "version" };
  if (!row.generatedJson) return { status: "unreadable", reason: "empty" };
  let value: unknown;
  try { value = JSON.parse(row.generatedJson); }
  catch { return { status: "unreadable", reason: "json" }; }
  const parsed = activityExerciseSchema.safeParse(value);
  return parsed.success
    ? { status: "readable", exercise: parsed.data.format === "atelier" ? fairGaps(parsed.data) : parsed.data }
    : { status: "unreadable", reason: "shape" };
}

/** For actions that require content; collection readers must skip unreadable rows. */
export function requireExercise(row: Parameters<typeof readExercise>[0]): ActivityExercise {
  const result = readExercise(row);
  if (result.status === "unreadable") throw new Error(unreadableExerciseMessage);
  return result.exercise;
}
