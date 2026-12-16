// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "../db";

/**
 * The name and picture on the Profil menu. No accounts: one learner on this machine, kept as the
 * learner's address is, so it travels with a backup. 15.1's profiles can read it as the first one.
 */
export const learnerProfileSchema = z.object({
  name: z.string().trim().max(60),
  /** A small square picture, made in the browser. Only an image, as data, so it can't load anything. */
  picture: z
    .string()
    .max(200_000)
    .regex(/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/)
    .nullable(),
});
export type LearnerProfile = z.infer<typeof learnerProfileSchema>;

const id = "learner-profile-setting";
const EMPTY: LearnerProfile = { name: "", picture: null };

export async function savedLearnerProfile(): Promise<LearnerProfile> {
  const row = await db.practiceSession.findUnique({ where: { id } });
  if (!row) return EMPTY;
  try {
    const parsed = learnerProfileSchema.safeParse(JSON.parse(row.metaJson || "{}"));
    return parsed.success ? parsed.data : EMPTY;
  } catch {
    return EMPTY;
  }
}

export async function saveLearnerProfile(profile: LearnerProfile) {
  const metaJson = JSON.stringify(profile);
  await db.practiceSession.upsert({
    where: { id },
    create: { id, kind: "learner_profile_setting", questionsJson: "{}", metaJson },
    update: { metaJson },
  });
  return profile;
}
