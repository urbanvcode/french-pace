// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { GenerationProviderId } from "../config";
import { anthropicProvider } from "./anthropic";
import { codexCliProvider } from "./codex-cli";
import { geminiCliProvider } from "./gemini-cli";
import { geminiProvider } from "./gemini";
import { openaiProvider, openrouterProvider } from "./openai";
import type { GenerationProvider } from "./types";

export * from "./call-limits";
export * from "./errors";
export * from "./types";

export const GENERATION_PROVIDERS: Record<GenerationProviderId, GenerationProvider> = {
  "codex-cli": codexCliProvider,
  "gemini-cli": geminiCliProvider,
  gemini: geminiProvider,
  anthropic: anthropicProvider,
  openai: openaiProvider,
  openrouter: openrouterProvider,
};
