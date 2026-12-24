// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { AUTOMATIC_PROVIDERS } from "../../ai/automatic-providers";

export const GENERATION_STAGES = [
  "plan",
  "document",
  "questions",
  "enrich",
  "repair",
  "review",
  "audit",
  "analysis",
] as const;
export type GenerationStage = (typeof GENERATION_STAGES)[number];
export type GenerationProviderId = (typeof AUTOMATIC_PROVIDERS)[number];
export type CodexReasoning = "low" | "medium" | "high";

export type StageConfig = {
  /** null: the provider has no model setting here. API providers then read <NAME>_MODEL. */
  model: string | null;
  /** null: the provider has no reasoning control. */
  reasoning: CodexReasoning | null;
  /** The call is killed at this point. */
  timeoutMs: number;
  /** Past this, a call counts as slow but keeps running. Reported as `timing.slow`. */
  softTimeoutMs: number | null;
  /** null: leave the provider's own limit in place. */
  maxOutputTokens: number | null;
  /** Extra tries after the first call fails. */
  retries: number;
  /** Pause before a retry. */
  retryDelayMs: number;
  fallbackModels: string[];
  /** Calls at once for the provider, whatever the stage. null: only the queue's own limit applies. */
  maxParallelCalls: number | null;
  /** After a limit error, no new call starts for this long. */
  limitCooldownMs: number;
};

type ProviderDefaults = {
  envPrefix: string;
  base: StageConfig;
  stages?: Partial<Record<GenerationStage, Partial<StageConfig>>>;
};

const API_BASE: StageConfig = {
  model: null,
  reasoning: null,
  timeoutMs: 120_000,
  softTimeoutMs: null,
  maxOutputTokens: null,
  retries: 1,
  retryDelayMs: 1_000,
  fallbackModels: [],
  maxParallelCalls: null,
  limitCooldownMs: 30_000,
};

export const PROVIDER_DEFAULTS: Record<GenerationProviderId, ProviderDefaults> = {
  // Starting values from private/docs/overhaul/BASELINE.md section 5.
  "codex-cli": {
    envPrefix: "FRENCHPREP_CODEX",
    base: {
      model: "gpt-6-luna",
      reasoning: "medium",
      // Real-page analysis takes 256-280s today, so 240s can't be a kill limit yet.
      timeoutMs: 300_000,
      softTimeoutMs: 240_000,
      maxOutputTokens: null,
      retries: 0,
      retryDelayMs: 1_000,
      fallbackModels: [],
      // 6 after 147 raw calls at up to 6 at once and a real-length run of 24 calls at 4 through the
      // gateway showed no stall or limit (LUNA-LIMIT.md). A stalled call takes one off (call-limits.ts).
      maxParallelCalls: 6,
      limitCooldownMs: 30_000,
    },
    stages: { audit: { reasoning: "low" } },
  },
  "gemini-cli": {
    envPrefix: "FRENCHPREP_GEMINI_CLI",
    // Not measured; starts like Codex because it's also limited by account.
    base: {
      ...API_BASE,
      reasoning: null,
      timeoutMs: 300_000,
      retries: 0,
      maxParallelCalls: 2,
    },
  },
  gemini: {
    envPrefix: "FRENCHPREP_GEMINI",
    base: {
      ...API_BASE,
      fallbackModels: [
        "gemini-3.5-flash",
        "gemini-3.1-flash-lite",
        "gemini-flash-latest",
      ],
    },
  },
  anthropic: {
    envPrefix: "FRENCHPREP_ANTHROPIC",
    base: { ...API_BASE, maxOutputTokens: 14_000 },
  },
  openai: { envPrefix: "FRENCHPREP_OPENAI", base: API_BASE },
  openrouter: { envPrefix: "FRENCHPREP_OPENROUTER", base: API_BASE },
};

/**
 * Today's feature labels, placed on a stage. `reasoning` keeps a value that
 * differs from the stage's Codex default; these haven't been measured, so they
 * stay as they were. Features label their requests explicitly; unclassified
 * work uses `general`.
 */
export const LEGACY_TASKS = {
  general: { stage: "document" },
  "vocabulary-card": { stage: "enrich" },
  "vocabulary-series": { stage: "document" },
  "study-content": { stage: "analysis" },
  "activity-content": { stage: "document" },
  "grammar-exercise": { stage: "questions" },
  // An atelier is written once and read by a solver that has no key: both need to think (measured
  // on real ateliers: at medium, « Avant lundi, elle rendra / aura rendu » passed as one answer).
  "atelier-writing": { stage: "questions", reasoning: "high" },
  "atelier-check": { stage: "review", reasoning: "high" },
  // What people say in a listening or speaking activity, and nothing else. Blind reviews on 24 Dec 2026 put
  // this model first in every type; at low it wrote as well as at high, for a fraction of the thinking.
  "spoken-script": { stage: "document", reasoning: "low", model: "gpt-6.3-astra" },
  "schedule-content": { stage: "plan" },
  "writing-assistance": { stage: "enrich" },
  tutor: { stage: "enrich" },
  translation: { stage: "enrich", reasoning: "low" },
  "simple-examples": { stage: "enrich", reasoning: "low" },
  "writing-correction": { stage: "review", reasoning: "high" },
  "grammar-analysis": { stage: "analysis", reasoning: "high" },
  "schedule-analysis": { stage: "analysis", reasoning: "high" },
  // Checks and repairs of generated activities.
  assessment: { stage: "review" },
  // The last word on a rewritten quiz: measured at this setting, it caught what "assessment" passed.
  "tutor-quiz-recheck": { stage: "review", reasoning: "high" },
  // Grading the learner's own answers: never measured, so it stays high.
  "answer-grading": { stage: "review", reasoning: "high" },
  "lesson-analysis": { stage: "analysis", reasoning: "high" },
} as const satisfies Record<
  string,
  { stage: GenerationStage; reasoning?: CodexReasoning; /** A Codex model of its own, whatever the general one is. */ model?: string }
>;
export type GenerationTask = keyof typeof LEGACY_TASKS;
