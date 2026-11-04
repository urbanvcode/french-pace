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

/** `generate()` moves onto these in Chunk 2.4. */
export const GENERATION_PROVIDERS: Record<GenerationProviderId, GenerationProvider> = {
  "codex-cli": codexCliProvider,
  "gemini-cli": geminiCliProvider,
  gemini: geminiProvider,
  anthropic: anthropicProvider,
  openai: openaiProvider,
  openrouter: openrouterProvider,
};
