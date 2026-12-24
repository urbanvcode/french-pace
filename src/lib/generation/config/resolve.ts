// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFileSync } from "node:fs";
import { dataPath } from "../../runtime-paths";
import {
  LEGACY_TASKS,
  PROVIDER_DEFAULTS,
  type CodexReasoning,
  type GenerationProviderId,
  type GenerationStage,
  type GenerationTask,
  type StageConfig,
} from "./defaults";

/**
 * Contents of data/generation-settings.json, for example:
 * { "codex-cli": { "all": { "timeoutMs": 200000 }, "stages": { "review": { "reasoning": "low" } } } }
 */
export type GenerationSettings = Partial<
  Record<
    GenerationProviderId,
    {
      all?: Partial<StageConfig>;
      stages?: Partial<Record<GenerationStage, Partial<StageConfig>>>;
    }
  >
>;

const positive = (value: unknown) => {
  const number = value === "" || value === null ? NaN : Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
};
const notNegative = (value: unknown) => {
  const number = value === "" || value === null ? NaN : Number(value);
  return Number.isInteger(number) && number >= 0 ? number : undefined;
};

/** A bad value in settings or the environment is ignored, never passed to a provider. */
const FIELDS: {
  [K in keyof StageConfig]: {
    env: string;
    parse: (value: unknown) => StageConfig[K] | undefined;
  };
} = {
  model: {
    env: "MODEL",
    parse: (value) =>
      typeof value === "string" && value.trim() ? value.trim() : undefined,
  },
  reasoning: {
    env: "REASONING",
    parse: (value) =>
      value === "low" || value === "medium" || value === "high"
        ? (value as CodexReasoning)
        : undefined,
  },
  timeoutMs: { env: "TIMEOUT_MS", parse: positive },
  softTimeoutMs: { env: "SOFT_TIMEOUT_MS", parse: positive },
  maxOutputTokens: { env: "MAX_OUTPUT_TOKENS", parse: positive },
  retries: { env: "RETRIES", parse: notNegative },
  retryDelayMs: { env: "RETRY_DELAY_MS", parse: notNegative },
  maxParallelCalls: { env: "MAX_PARALLEL_CALLS", parse: positive },
  limitCooldownMs: { env: "LIMIT_COOLDOWN_MS", parse: notNegative },
  fallbackModels: {
    env: "FALLBACK_MODELS",
    parse: (value) => {
      const list =
        typeof value === "string"
          ? value.split(",")
          : Array.isArray(value)
            ? value
            : null;
      return list
        ?.filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean);
    },
  },
};
const FIELD_NAMES = Object.keys(FIELDS) as (keyof StageConfig)[];

function clean(values: unknown): Partial<StageConfig> {
  if (!values || typeof values !== "object") return {};
  const source = values as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const name of FIELD_NAMES) {
    const parsed = FIELDS[name].parse(source[name]);
    if (parsed !== undefined) result[name] = parsed;
  }
  return result as Partial<StageConfig>;
}

type Env = Record<string, string | undefined>;

function fromEnv(prefix: string, env: Env) {
  return clean(
    Object.fromEntries(
      FIELD_NAMES.map((name) => [name, env[`${prefix}_${FIELDS[name].env}`]]),
    ),
  );
}

export function generationSettingsFile() {
  return dataPath("generation-settings.json");
}

export function readGenerationSettings(
  file = generationSettingsFile(),
): GenerationSettings {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object"
      ? (parsed as GenerationSettings)
      : {};
  } catch {
    console.warn("[generation] generation-settings.json is not valid JSON; ignored.");
    return {};
  }
}

/** Order: stage default, then task default, then saved settings, then the environment. */
export function resolveGenerationConfig({
  provider,
  task,
  stage,
  reasoning,
  settings = readGenerationSettings(),
  env = process.env,
}: {
  provider: GenerationProviderId;
  task?: GenerationTask;
  /** Takes priority over the stage of `task`. */
  stage?: GenerationStage;
  /** One call's choice, such as a repair. Beats every layer, but gives a provider with no
   * reasoning control none. */
  reasoning?: CodexReasoning;
  settings?: GenerationSettings;
  env?: Env;
}): StageConfig {
  const legacy: { stage: GenerationStage; reasoning?: CodexReasoning; model?: string } | undefined =
    LEGACY_TASKS[task ?? "general"];
  const resolvedStage = stage ?? legacy?.stage ?? LEGACY_TASKS.general.stage;
  const defaults = PROVIDER_DEFAULTS[provider];
  const saved = settings[provider];
  const resolved: StageConfig = {
    ...defaults.base,
    ...defaults.stages?.[resolvedStage],
    ...(legacy?.reasoning && defaults.base.reasoning
      ? { reasoning: legacy.reasoning }
      : {}),
    ...clean(saved?.all),
    ...clean(saved?.stages?.[resolvedStage]),
    ...fromEnv(defaults.envPrefix, env),
  };
  // A task with a model of its own keeps it, with its level: the general setting is for everything else.
  if (provider === "codex-cli" && legacy?.model)
    return { ...resolved, model: env.FRENCHPREP_CODEX_SCRIPT_MODEL?.trim() || legacy.model, reasoning: reasoning ?? legacy.reasoning ?? resolved.reasoning };
  return reasoning && resolved.reasoning ? { ...resolved, reasoning } : resolved;
}
