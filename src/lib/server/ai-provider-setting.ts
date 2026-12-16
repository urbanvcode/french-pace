// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../db";
import {
  isAutomaticProvider,
  type AutomaticProvider,
} from "../ai/automatic-providers";

const id = "ai-provider-setting";

export async function savedAIProvider(): Promise<AutomaticProvider | null> {
  const row = await db.practiceSession.findUnique({ where: { id } });
  if (!row) return null;
  try {
    const value: unknown = JSON.parse(row.metaJson || "{}")?.provider;
    return isAutomaticProvider(value) ? value : null;
  } catch {
    return null;
  }
}

/** The first browser imports its old choice; later browsers cannot overwrite it. */
export async function saveAIProvider(
  provider: AutomaticProvider,
  initialize = false,
) {
  const row = await db.practiceSession.upsert({
    where: { id },
    create: {
      id,
      kind: "ai_provider_setting",
      questionsJson: "{}",
      metaJson: JSON.stringify({ provider }),
    },
    update: initialize ? {} : { metaJson: JSON.stringify({ provider }) },
  });
  return JSON.parse(row.metaJson!).provider as AutomaticProvider;
}
