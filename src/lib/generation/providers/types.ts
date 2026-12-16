// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type {
  CodexReasoning,
  GenerationProviderId,
  GenerationStage,
  GenerationTask,
} from "../config";

/** `unknown`: the provider didn't say, as CLI output often doesn't. */
export type ProviderFinish = "stop" | "length" | "unknown";

export type ResponseFormat =
  | { type: "text" }
  | { type: "json" }
  | { type: "json-schema"; name: string; schema: Record<string, unknown> };

export type CompletionRequest = {
  prompt: string;
  /** Defaults to `json`, as `generate()` does. */
  responseFormat?: ResponseFormat;
  image?: { mimeType: string; data: string };
  audio?: { mimeType: string; data: string }[];
  files?: { mimeType: string; fileUri: string }[];
  task?: GenerationTask;
  /** Takes priority over the stage of `task`. */
  stage?: GenerationStage;
  /** This call only, such as a low-effort repair. Ignored by providers with no such setting. */
  reasoning?: CodexReasoning;
  signal?: AbortSignal;
  /** Called on each sign of life from a CLI. Codex sends events but no partial text. */
  onActivity?: (type: string) => void;
  /** Return a cut-off reply with `finish: "length"` instead of throwing `ProviderTruncatedError`. */
  acceptPartial?: boolean;
};

export type CompletionUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
  /** Thinking tokens, where the provider reports them separately. */
  reasoningTokens: number | null;
};

export type CompletionTiming = {
  /** From the start of `complete()`, including failed attempts and pauses. */
  totalMs: number;
  /** Calls made to the provider, across retries and fallback models. */
  attempts: number;
  /** Took longer than `softTimeoutMs` but still finished. */
  slow: boolean;
  /** CLI only, within the last attempt. */
  firstEventMs?: number;
  turnStartedMs?: number;
};

export type CompletionResult = {
  text: string;
  finish: ProviderFinish;
  /** The model that replied, which may be a fallback. */
  model: string;
  usage: CompletionUsage | null;
  timing: CompletionTiming;
};

export type ProviderCapabilities = {
  /** Accepts a JSON schema for the reply. Some OpenRouter models may ignore it and Codex only takes strict ones, so always validate. */
  schemaOutput: boolean;
  /** Can be told to reply in JSON without a schema. */
  jsonMode: boolean;
  image: boolean;
  audio: boolean;
  files: boolean;
};

export type ProviderStatus = {
  id: GenerationProviderId;
  configured: boolean;
  /** Empty when no model is set. */
  model: string;
};

export interface GenerationProvider {
  readonly id: GenerationProviderId;
  capabilities(): ProviderCapabilities;
  status(): ProviderStatus;
  /** Rejects with a `ProviderError` subclass, or with "Génération annulée." when `signal` aborts. */
  complete(request: CompletionRequest): Promise<CompletionResult>;
}
