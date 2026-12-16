// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { queuedGeneration } from "./request-queue";
import { codexModelFor } from "./local-cli";
import { codexReasoningFor, type GenerationTask } from "./generation-policy";
import { GENERATION_PROVIDERS } from "../generation/providers";
import { AIFeatureRequiredError, callAI } from "./gateway";
import type { AIFeature } from "./features";
import { AUTOMATIC_PROVIDERS } from "./automatic-providers";
import { CodexStreamError, streamCodexReply } from "./codex-stream";
// Preserve old validated imports and saved records; availability and the UI
// expose only automatic connections.
export const providers = ["manual", ...AUTOMATIC_PROVIDERS] as const;
export type Provider = (typeof providers)[number];

export function providerStatus() {
  return AUTOMATIC_PROVIDERS.map((id) => GENERATION_PROVIDERS[id].status());
}

/**
 * A time limit that starts when the model call starts, not while the call waits for a
 * turn under the call limit. A wait of any length can't use it up.
 */
export type TurnDeadline = {
  readonly ms: number;
  /** Null until the first call using it gets its turn. */
  readonly signal: AbortSignal | null;
  start(): AbortSignal;
};
export function turnDeadline(ms: number): TurnDeadline {
  let signal: AbortSignal | null = null;
  return {
    ms,
    get signal() {
      return signal;
    },
    start: () => (signal ??= AbortSignal.timeout(ms)),
  };
}

type GenerationOptions = {
  json?: boolean;
  image?: { mimeType: string; data: string };
  audio?: { mimeType: string; data: string }[];
  files?: { mimeType: string; fileUri: string }[];
  task?: GenerationTask;
  signal?: AbortSignal;
  /**
   * The reply so far, as it is written, where the connection can say (Codex CLI, with no picture or
   * file). Called with "" when a stream is abandoned for the ordinary call. Other connections never call it.
   */
  onText?: (soFar: string) => void;
};
export type GenerateOptions = GenerationOptions & {
  feature: AIFeature;
  /** Stops this one call this long after it gets its turn. */
  timeoutMs?: number;
  /** Limits that start when this call gets its turn. A shared one starts with the first
   * call to use it and then stops every call using it. */
  deadlines?: TurnDeadline[];
};

async function executeGeneration(
  provider: Provider,
  prompt: string,
  { json = true, image, audio, files, task, signal, onText }: GenerationOptions,
) {
  if (provider === "manual")
    throw new Error(
      "Choose an account or API connection in IA et réglages to use AI features.",
    );
  assertAIAllowed();
  if (onText && provider === "codex-cli" && !image && !audio?.length && !files?.length) {
    try {
      return await streamCodexReply(prompt, { task, signal, onText });
    } catch (error) {
      if (!(error instanceof CodexStreamError)) throw error;
      // The stream couldn't finish: what was shown goes, and the ordinary call answers.
      onText("");
    }
  }
  // Callers parse the text themselves, so a cut-off reply reaches them as text,
  // as it always has. `generateValidatedJson` recognises it there.
  const { text } = await GENERATION_PROVIDERS[provider].complete({
    prompt,
    responseFormat: { type: json ? "json" : "text" },
    image,
    audio,
    files,
    task,
    signal,
    acceptPartial: true,
  });
  return text;
}

/** Isolated test runs must never reach a real AI account, CLI or API. */
function assertAIAllowed() {
  if (process.env.FRENCHPREP_BLOCK_AI === "1")
    throw new Error(
      "AI generation is disabled in isolated tests; mock the request.",
    );
}

export async function generate(
  provider: Provider,
  prompt: string,
  options: GenerateOptions,
): Promise<string> {
  const { signal, feature, timeoutMs, deadlines, onText, ...request } = options ?? {};
  if (!feature) throw new AIFeatureRequiredError();
  if (provider === "manual") return executeGeneration(provider, prompt, request);
  assertAIAllowed();
  // The queue hashes these to find saved replies, so naming a call must not change them.
  // A call with no options used to mean `{ json: true }`.
  const storedOptions =
    Object.keys(request).length || signal || timeoutMs || deadlines
      ? request
      : { json: true };
  return callAI(
    {
      feature,
      provider,
      // API providers can fall back to another model; this is the configured one.
      model:
        provider === "codex-cli"
          ? codexModelFor(options.task)
          : provider === "gemini-cli"
            ? null
            : GENERATION_PROVIDERS[provider].status().model || null,
      task: options.task,
      reasoning:
        provider === "codex-cli" ? codexReasoningFor(options.task) : null,
      promptChars: prompt.length,
    },
    (pass) =>
      queuedGeneration(
        provider,
        prompt,
        storedOptions,
        (queueSignal) =>
          executeGeneration(provider, prompt, {
            ...request,
            onText,
            // Created here, once the call has its turn.
            signal: combineSignals([
              signal,
              queueSignal,
              ...(deadlines ?? []).map((item) => item.start()),
              timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
            ]),
          }),
        pass,
      ),
  );
}

function combineSignals(signals: (AbortSignal | undefined)[]) {
  const present = signals.filter((item): item is AbortSignal => !!item);
  return present.length > 1 ? AbortSignal.any(present) : present[0];
}
