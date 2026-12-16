// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "../db";

/** How the learner is addressed. Unset keeps what the recipes do today: they avoid marking it. */
export const learnerAddresses = ["feminine", "masculine"] as const;
export const learnerAddressSchema = z.enum(learnerAddresses);
export type LearnerAddress = z.infer<typeof learnerAddressSchema>;

const id = "learner-address-setting";

export async function savedLearnerAddress(): Promise<LearnerAddress | null> {
  const row = await db.practiceSession.findUnique({ where: { id } });
  if (!row) return null;
  try {
    const parsed = learnerAddressSchema.safeParse(JSON.parse(row.metaJson || "{}")?.address);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function saveLearnerAddress(address: LearnerAddress | null) {
  const metaJson = JSON.stringify({ address });
  await db.practiceSession.upsert({
    where: { id },
    create: { id, kind: "learner_address_setting", questionsJson: "{}", metaJson },
    update: { metaJson },
  });
  return address;
}
