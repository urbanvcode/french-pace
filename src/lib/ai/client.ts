import { queuedGeneration } from "./request-queue";
import { codexModelFor } from "./local-cli";
import { codexReasoningFor, type GenerationTask } from "./generation-policy";
import { GENERATION_PROVIDERS } from "../generation/providers";
import { measureGenerationCall } from "./telemetry";
import { AUTOMATIC_PROVIDERS } from "./automatic-providers";
// Preserve old validated imports and saved records; availability and the UI
// expose only automatic connections.
export const providers = ["manual", ...AUTOMATIC_PROVIDERS] as const;
export type Provider = (typeof providers)[number];

export function providerStatus() {
  return AUTOMATIC_PROVIDERS.map((id) => GENERATION_PROVIDERS[id].status());
}

type GenerateOptions = {
  json?: boolean;
  image?: { mimeType: string; data: string };
  audio?: { mimeType: string; data: string }[];
  files?: { mimeType: string; fileUri: string }[];
  task?: GenerationTask;
  signal?: AbortSignal;
};

async function executeGeneration(
  provider: Provider,
  prompt: string,
  { json = true, image, audio, files, task, signal }: GenerateOptions,
) {
  if (provider === "manual")
    throw new Error(
      "Choose an account or API connection in IA et réglages to use AI features.",
    );
  assertAIAllowed();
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
  options: GenerateOptions = { json: true },
): Promise<string> {
  if (provider === "manual")
    return executeGeneration(provider, prompt, options);
  assertAIAllowed();
  const { signal, ...storedOptions } = options;
  return measureGenerationCall(
    {
      provider,
      // API providers can fall back to another model; this is the configured one.
      model:
        provider === "codex-cli"
          ? codexModelFor(options.task)
          : provider === "gemini-cli"
            ? null
            : GENERATION_PROVIDERS[provider].status().model || null,
      task: options.task ?? "general",
      reasoning:
        provider === "codex-cli" ? codexReasoningFor(options.task) : null,
      promptChars: prompt.length,
    },
    (markStarted) =>
      queuedGeneration(provider, prompt, storedOptions, (queueSignal) => {
        markStarted();
        return executeGeneration(provider, prompt, {
          ...options,
          signal:
            signal && queueSignal
              ? AbortSignal.any([signal, queueSignal])
              : queueSignal || signal,
        });
      }),
  );
}
