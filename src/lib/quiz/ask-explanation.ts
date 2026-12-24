// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { post } from "@/components/ui";
import { readyAIProvider } from "@/lib/use-ai-provider";
import type { AnswerExplanation, ExplainInput } from "./explain-answer";

/** Asks for a fuller reason, on the connection chosen in the settings. */
export async function askExplanation(input: ExplainInput) {
  const { provider } = await readyAIProvider();
  return (await post<{ explanation: AnswerExplanation }>("/api/explain-answer", { ...input, provider })).explanation;
}
