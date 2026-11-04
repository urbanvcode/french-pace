import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { resolveGenerationConfig, type GenerationProviderId } from "../config";
import {
  assertCanRun,
  runAttempts,
  type AttemptInput,
  type ProviderReply,
} from "./attempts";
import { ProviderAuthError } from "./errors";
import type { GenerationProvider, ProviderCapabilities } from "./types";

export type ApiCallInput = AttemptInput & { apiKey: string };
export type ApiReply = ProviderReply;

type ApiAdapter = {
  id: GenerationProviderId;
  /** `GEMINI` reads GEMINI_API_KEY and GEMINI_MODEL. */
  envName: string;
  capabilities: ProviderCapabilities;
  /** One call with no retries; the SDK's own retries must be off so the deadline holds. */
  call: (input: ApiCallInput) => Promise<ApiReply>;
};

function readEnv(name: string) {
  if (process.env[name]) return process.env[name]!;
  try {
    const file = path.join(process.cwd(), ".env.local");
    if (existsSync(file)) {
      const match = readFileSync(file, "utf8").match(
        new RegExp(`^${name}=(.*)$`, "m"),
      );
      if (match) return match[1].trim();
    }
  } catch {}
  return "";
}

export function createApiProvider(adapter: ApiAdapter): GenerationProvider {
  const { id, envName, capabilities } = adapter;
  const modelFor = (configured: string | null) =>
    configured || readEnv(`${envName}_MODEL`);

  return {
    id,
    capabilities: () => capabilities,
    status() {
      const model = modelFor(resolveGenerationConfig({ provider: id }).model);
      return {
        id,
        configured: !!readEnv(`${envName}_API_KEY`) && !!model,
        model,
      };
    },
    async complete(request) {
      assertCanRun(id, capabilities, request);
      const config = resolveGenerationConfig({
        provider: id,
        task: request.task,
        stage: request.stage,
      });
      const apiKey = readEnv(`${envName}_API_KEY`);
      const primaryModel = modelFor(config.model);
      if (!apiKey || !primaryModel)
        throw new ProviderAuthError(
          `Set ${envName}_API_KEY and ${envName}_MODEL in .env.local, then restart the app.`,
          { provider: id, model: primaryModel || null },
        );
      return runAttempts({ id, config, primaryModel, request }, (input) =>
        adapter.call({ ...input, apiKey }),
      );
    },
  };
}
