// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "../db";

const levelSchema = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);

/**
 * The level the learner studies at: their active study plan's. A one-off activity's own schedule says
 * what that activity asked for, not who the learner is, so it doesn't count. Null when there's no plan.
 */
export async function savedLearnerLevel() {
  const schedule = await db.studySchedule.findFirst({
    where: { active: true, track: { not: "on_demand" } },
    orderBy: { createdAt: "desc" },
    select: { currentLevel: true },
  });
  const level = levelSchema.safeParse(schedule?.currentLevel);
  return level.success ? level.data : null;
}
