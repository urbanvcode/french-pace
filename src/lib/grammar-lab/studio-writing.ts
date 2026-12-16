// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
export const studioWritingReviewSchema = z.object({
  status: z.enum(["target_met", "revise", "try_target", "uncertain"]),
  summary: z.string().min(10).max(1200),
  checks: z
    .array(
      z.object({
        target: z.string().min(1).max(250),
        evidence: z.string().max(500),
        status: z.enum(["met", "revise", "absent", "uncertain"]),
        explanation: z.string().min(5).max(700),
      }),
    )
    .min(1)
    .max(5),
  changes: z
    .array(
      z.object({
        before: z.string().min(1).max(500),
        after: z.string().min(1).max(500),
        reason: z.string().min(5).max(700),
      }),
    )
    .max(4),
  nextStep: z.string().min(5).max(800),
});
export type StudioWritingReview = z.infer<typeof studioWritingReviewSchema>;
export function validateStudioWritingReview(value: unknown, source: string) {
  const result = studioWritingReviewSchema.parse(value);
  for (const check of result.checks)
    if (check.evidence && !source.includes(check.evidence))
      throw new Error("La preuve doit citer exactement le texte de l’élève.");
  for (const change of result.changes)
    if (!source.includes(change.before) || change.before === change.after)
      throw new Error(
        "Corrigez uniquement un passage réellement écrit et qui change.",
      );
  if (
    result.status === "target_met" &&
    result.checks.some((c) => c.status !== "met")
  )
    throw new Error("Le verdict contredit les critères.");
  return result;
}
