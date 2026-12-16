// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { cliArgs, writeGeminiSandbox } from "../../ai/local-cli";
import { ProviderIncompleteError } from "./errors";
import { cliFailure, createCliProvider } from "./cli-provider";
import type { CompletionUsage } from "./types";

type GeminiOutput = {
  response?: unknown;
  error?: { message?: unknown } | string | null;
  stats?: {
    models?: Record<
      string,
      { tokens?: { prompt?: number; candidates?: number; thoughts?: number } }
    >;
  };
};

function usageFrom(output: GeminiOutput): CompletionUsage | null {
  const models = Object.values(output.stats?.models ?? {});
  if (!models.length) return null;
  const sum = (key: "prompt" | "candidates" | "thoughts") =>
    models.reduce((total, model) => total + (model.tokens?.[key] ?? 0), 0);
  return {
    inputTokens: sum("prompt"),
    outputTokens: sum("candidates"),
    reasoningTokens: sum("thoughts"),
  };
}

function errorText(output: GeminiOutput | null) {
  const error = output?.error;
  if (!error) return "";
  return typeof error === "string" ? error : String(error.message ?? "");
}

export const geminiCliProvider = createCliProvider({
  id: "gemini-cli",
  defaultModel: "Gemini CLI",
  capabilities: {
    schemaOutput: false,
    jsonMode: false,
    image: false,
    audio: false,
    files: false,
  },
  async attempt({ model, request, responseFormat, work, env, run }) {
    await writeGeminiSandbox(work, env);
    const args = cliArgs("gemini-cli");
    if (responseFormat.type === "text")
      args[args.indexOf("--prompt") + 1] =
        "Respond to the supplied study request. Do not use tools.";
    // Gemini CLI writes one JSON document at the end, so there's nothing to read before then.
    let active = false;
    const { code, stdout, stderr } = await run(args, () => {
      if (!active) request.onActivity?.("output");
      active = true;
    });
    let output: GeminiOutput | null = null;
    try {
      output = JSON.parse(stdout);
    } catch {}
    const detail = errorText(output);
    if (code !== 0 || detail) throw cliFailure("gemini-cli", model, detail, stderr);
    if (!output) {
      if (!stdout.trim()) throw cliFailure("gemini-cli", model, "", stderr);
      throw new ProviderIncompleteError({
        provider: "gemini-cli",
        model,
        partialText: stdout,
      });
    }
    return {
      text: typeof output.response === "string" ? output.response : "",
      finish: "unknown",
      usage: usageFrom(output),
    };
  },
});
