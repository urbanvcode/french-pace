// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  resolveGenerationConfig,
  type CodexReasoning,
  type GenerationTask,
} from "../generation/config";

export type { CodexReasoning, GenerationTask };

export function codexReasoningFor(
  task: GenerationTask = "general",
  override = process.env.FRENCHPREP_CODEX_REASONING,
): CodexReasoning {
  return resolveGenerationConfig({
    provider: "codex-cli",
    task,
    env: { FRENCHPREP_CODEX_REASONING: override },
  }).reasoning as CodexReasoning;
}

export function codexModelFor(task: GenerationTask = "general") {
  return resolveGenerationConfig({ provider: "codex-cli", task }).model as string;
}
