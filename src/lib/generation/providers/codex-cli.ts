// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { cliArgs } from "../../ai/local-cli";
import { ProviderIncompleteError } from "./errors";
import { cliFailure, createCliProvider } from "./cli-provider";
import type { CompletionUsage, ResponseFormat } from "./types";

/**
 * Whether `--output-schema` will take this schema. Codex rejects the app's real
 * ones (private/docs/overhaul/BASELINE.md section 4): the root must be a plain object,
 * and every object must list all its keys as required and forbid others.
 */
export function isStrictSchema(schema: unknown, root = true): boolean {
  if (Array.isArray(schema)) return schema.every((item) => isStrictSchema(item, false));
  if (!schema || typeof schema !== "object") return true;
  const node = schema as Record<string, unknown>;
  if (root && node.type !== "object") return false;
  if (node.type === "object") {
    const properties = (node.properties ?? {}) as Record<string, unknown>;
    const required = Array.isArray(node.required) ? node.required : [];
    if (
      node.additionalProperties !== false ||
      !Object.keys(properties).every((key) => required.includes(key))
    )
      return false;
  }
  return Object.entries(node).every(([key, value]) =>
    key === "properties" && value && typeof value === "object"
      ? isStrictSchema(Object.values(value), false)
      : key === "enum" || key === "const" || key === "default"
        ? true
        : isStrictSchema(value, false),
  );
}

type CodexEvent = {
  type?: string;
  message?: unknown;
  error?: { message?: unknown };
  item?: { type?: string; text?: unknown };
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    reasoning_output_tokens?: number;
  };
};

/** Reads `codex exec --json` line by line. Codex sends no text deltas, so this is for liveness and timing. */
export function readCodexEvents(onEvent?: (type: string) => void) {
  const started = Date.now();
  const state = {
    answer: "",
    completed: false,
    failed: false,
    issue: "",
    malformed: false,
    usage: null as CompletionUsage | null,
    firstEventMs: undefined as number | undefined,
    turnStartedMs: undefined as number | undefined,
  };
  return {
    state,
    line(line: string) {
      let event: CodexEvent;
      try {
        event = JSON.parse(line);
      } catch {
        state.malformed = true;
        return;
      }
      const type = String(event.type ?? "unknown");
      state.firstEventMs ??= Date.now() - started;
      onEvent?.(type);
      const detail = String(event.error?.message || event.message || "");
      if (type === "turn.started") state.turnStartedMs ??= Date.now() - started;
      if (type === "turn.failed") {
        state.failed = true;
        state.issue = detail || state.issue;
      }
      // Codex reports stream retries ("Reconnecting… 1/5") as error events and
      // then completes the turn; only an unfinished turn fails.
      if (type === "error") state.issue = detail || state.issue;
      if (type === "item.completed" && event.item?.type === "agent_message")
        state.answer = String(event.item.text ?? "");
      if (type === "turn.completed") {
        state.completed = true;
        if (event.usage)
          state.usage = {
            inputTokens: event.usage.input_tokens ?? null,
            outputTokens: event.usage.output_tokens ?? null,
            reasoningTokens: event.usage.reasoning_output_tokens ?? null,
          };
      }
    },
  };
}

function strictSchemaOf(format: ResponseFormat) {
  return format.type === "json-schema" && isStrictSchema(format.schema)
    ? format.schema
    : null;
}

export const codexCliProvider = createCliProvider({
  id: "codex-cli",
  defaultModel: "codex",
  capabilities: {
    // Only for strict schemas; others are left to the validators after the reply.
    schemaOutput: true,
    jsonMode: false,
    image: false,
    audio: false,
    files: false,
  },
  async attempt({ model, reasoning, request, responseFormat, work, run }) {
    const args = cliArgs("codex-cli", model, reasoning ?? undefined);
    const schema = strictSchemaOf(responseFormat);
    if (schema) {
      const file = path.join(work, "schema.json");
      await writeFile(file, JSON.stringify(schema));
      args.splice(args.indexOf("--json"), 0, "--output-schema", file);
    }
    const events = readCodexEvents((type) => request.onActivity?.(type));
    const { code, stderr } = await run(args, events.line);
    const { state } = events;
    const context = { provider: "codex-cli" as const, model };
    if (state.failed || code !== 0)
      throw cliFailure("codex-cli", model, state.issue, stderr);
    if (!state.completed) {
      // A clean exit with a stream error and no answer is a failure, not a cut-off.
      if (state.issue && !state.answer)
        throw cliFailure("codex-cli", model, state.issue, stderr);
      if (state.answer || state.malformed)
        throw new ProviderIncompleteError({
          ...context,
          partialText: state.answer,
        });
    }
    return {
      text: state.answer,
      finish: "unknown",
      usage: state.usage,
      timing: {
        firstEventMs: state.firstEventMs,
        turnStartedMs: state.turnStartedMs,
      },
    };
  },
});
