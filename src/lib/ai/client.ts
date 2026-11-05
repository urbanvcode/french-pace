import { queuedGeneration } from "./request-queue";
import { codexModelFor } from "./local-cli";
import { codexReasoningFor, type GenerationTask } from "./generation-policy";
import { GENERATION_PROVIDERS } from "../generation/providers";
import { AIFeatureRequiredError, callAI } from "./gateway";
import type { AIFeature } from "./features";
import { AUTOMATIC_PROVIDERS } from "./automatic-providers";
// Preserve old validated imports and saved records; availability and the UI
// expose only automatic connections.
export const providers = ["manual", ...AUTOMATIC_PROVIDERS] as const;
export type Provider = (typeof providers)[number];

export function providerStatus() {
  return AUTOMATIC_PROVIDERS.map((id) => GENERATION_PROVIDERS[id].status());
}

type GenerationOptions = {
  json?: boolean;
  image?: { mimeType: string; data: string };
  audio?: { mimeType: string; data: string }[];
  files?: { mimeType: string; fileUri: string }[];
  task?: GenerationTask;
  signal?: AbortSignal;
};
export type GenerateOptions = GenerationOptions & { feature: AIFeature };

async function executeGeneration(
  provider: Provider,
  prompt: string,
  { json = true, image, audio, files, task, signal }: GenerationOptions,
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
  options: GenerateOptions,
): Promise<string> {
  const { signal, feature, ...request } = options ?? {};
  if (!feature) throw new AIFeatureRequiredError();
  if (provider === "manual") return executeGeneration(provider, prompt, request);
  assertAIAllowed();
  // The queue hashes these to find saved replies, so naming a call must not change them.
  // A call with no options used to mean `{ json: true }`.
  const storedOptions =
    Object.keys(request).length || signal ? request : { json: true };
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
            signal:
              signal && queueSignal
                ? AbortSignal.any([signal, queueSignal])
                : queueSignal || signal,
          }),
        pass,
      ),
  );
}
