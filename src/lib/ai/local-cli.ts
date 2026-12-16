// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { AsyncLocalStorage } from "node:async_hooks";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  codexModelFor,
  codexReasoningFor,
  type CodexReasoning,
} from "./generation-policy";
export { codexModelFor };
export type LocalProvider = "gemini-cli" | "codex-cli";
// Resolve official entrypoints without invoking a shell or reading authentication files.
export function cliEntrypoint(provider: LocalProvider) {
  const configured =
    process.env[
      provider === "gemini-cli" ? "GEMINI_CLI_PATH" : "CODEX_CLI_PATH"
    ];
  if (configured) return existsSync(configured) ? configured : null;
  const subs =
    provider === "gemini-cli"
      ? [
          path.join("@google", "gemini-cli", "bundle", "gemini.js"),
          path.join("@google", "gemini-cli", "dist", "index.js"),
        ]
      : [path.join("@openai", "codex", "bin", "codex.js")];
  const desktopCodexRoot = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "OpenAI", "Codex", "bin")
    : "";
  const desktopCodex =
    provider === "codex-cli" && desktopCodexRoot && existsSync(desktopCodexRoot)
      ? readdirSync(desktopCodexRoot, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => path.join(desktopCodexRoot, entry.name, "codex.exe"))
          .find((entry) => existsSync(entry))
      : undefined;
  const globalNpm = process.env.APPDATA
    ? path.join(process.env.APPDATA, "npm", "node_modules")
    : "";
  const baseDirs = [
    path.join(process.cwd(), "node_modules"),
    ...(globalNpm ? [globalNpm] : []),
    ...(process.env.PATH || "")
      .split(path.delimiter)
      .filter(Boolean)
      .flatMap((p) => [
        path.join(p, "node_modules"),
        path.join(p, "..", "lib", "node_modules"),
      ]),
  ];
  const candidates = [
    ...(desktopCodex ? [desktopCodex] : []),
    ...baseDirs.flatMap((b) => subs.map((sub) => path.join(b, sub))),
  ];
  return candidates.find((p) => existsSync(p)) || null;
}

export function cliArgs(
  provider: LocalProvider,
  model = codexModelFor(),
  reasoning: CodexReasoning = codexReasoningFor(),
) {
  return provider === "gemini-cli"
    ? [
        "--output-format",
        "json",
        "--prompt",
        "Respond to the supplied study request with JSON only. Do not use tools.",
      ]
    : [
        "exec",
        "--model",
        model,
        "--config",
        `model_reasoning_effort="${reasoning}"`,
        "--ignore-user-config",
        "--skip-git-repo-check",
        "--ephemeral",
        "--sandbox",
        "read-only",
        "--config",
        'approval_policy="never"',
        "--config",
        'web_search="disabled"',
        ...[
          "shell_tool",
          "unified_exec",
          "apps",
          "hooks",
          "multi_agent",
          "remote_plugin",
        ].flatMap((f) => ["--disable", f]),
        "--json",
        "-",
      ];
}
type LocalJob = {
  provider: string;
  model: string;
  reasoning: CodexReasoning | null;
  startedAt: number;
  child?: ChildProcessWithoutNullStreams;
  controller?: AbortController;
  cancelled: boolean;
};
const jobs = new Set<LocalJob>();
const tracking = new AsyncLocalStorage<{ job?: LocalJob }>();
export function withGenerationTracking<T>(fn: () => T): T {
  return tracking.run({}, fn);
}
export function localGenerationStatus() {
  const job = tracking.getStore()?.job || [...jobs][0];
  return {
    running: jobs.size > 0,
    provider: job?.provider ?? null,
    model: job?.model ?? null,
    reasoning: job?.reasoning ?? null,
    startedAt: job?.startedAt ?? null,
    activeCount: jobs.size,
  };
}
export function startJob(
  provider: string,
  model: string,
  controller?: AbortController,
  reasoning?: CodexReasoning,
) {
  const job: LocalJob = {
    provider,
    model,
    controller,
    reasoning: reasoning || null,
    startedAt: Date.now(),
    cancelled: false,
  };
  jobs.add(job);
  const scope = tracking.getStore();
  if (scope) scope.job = job;
  return job;
}
export function endJob(job: LocalJob) {
  jobs.delete(job);
}
export function cancelLocalGeneration() {
  let cancelled = false;
  for (const job of jobs) {
    job.cancelled = true;
    if (job.child) {
      job.child.kill();
      cancelled = true;
    }
    if (job.controller) {
      job.controller.abort();
      cancelled = true;
    }
  }
  return cancelled;
}
/** The CLI uses its own sign-in, so no API key reaches it. */
export function cliEnvironment() {
  const env = { ...process.env };
  for (const k of [
    "OPENAI_API_KEY",
    "CODEX_API_KEY",
    "GEMINI_API_KEY",
    "GOOGLE_API_KEY",
    "ANTHROPIC_API_KEY",
    "OPENROUTER_API_KEY",
    "GOOGLE_APPLICATION_CREDENTIALS",
    "GOOGLE_GENAI_USE_VERTEXAI",
  ])
    delete env[k];
  return env;
}
/** Settings that turn off Gemini CLI's tools, extensions, hooks and context files. */
export async function writeGeminiSandbox(work: string, env: NodeJS.ProcessEnv) {
  await mkdir(path.join(work, ".gemini"), { recursive: true });
  const policy = path.join(work, "no-tools.toml");
  await writeFile(
    policy,
    '[[rule]]\ntoolName = "*"\ndecision = "deny"\npriority = 999\n',
  );
  const settings = path.join(work, "settings.json");
  await writeFile(
    settings,
    JSON.stringify({
      tools: { core: [] },
      admin: {
        extensions: { enabled: false },
        mcp: { enabled: false },
        skills: { enabled: false },
      },
      hooksConfig: { enabled: false },
      skills: { enabled: false },
      policyPaths: [policy],
      security: { auth: { selectedType: "oauth-personal" } },
      context: { fileName: "FRENCHPREP_NO_CONTEXT.md" },
    }),
  );
  env.GEMINI_CLI_SYSTEM_SETTINGS_PATH = settings;
}
