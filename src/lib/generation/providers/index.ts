import { anthropicProvider } from "./anthropic";
import { geminiProvider } from "./gemini";
import { openaiProvider, openrouterProvider } from "./openai";

export * from "./errors";
export * from "./types";

/** The CLI adapters join this in Chunk 2.3; `generate()` moves onto it in Chunk 2.4. */
export const API_PROVIDERS = {
  gemini: geminiProvider,
  anthropic: anthropicProvider,
  openai: openaiProvider,
  openrouter: openrouterProvider,
};
