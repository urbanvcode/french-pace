// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  cliEntrypoint,
  cliEnvironment,
  endJob,
  startJob,
  type LocalProvider,
} from "../../ai/local-cli";
import { resolveGenerationConfig } from "../config";
import {
  assertCanRun,
  runAttempts,
  type AttemptInput,
  type ProviderReply,
} from "./attempts";
import {
  GenerationCancelledError,
  ProviderAuthError,
  ProviderError,
  ProviderRateLimitedError,
  ProviderRejectedError,
  ProviderTransientError,
  isLimitMessage,
} from "./errors";
import type { GenerationProvider, ProviderCapabilities } from "./types";

const MAX_OUTPUT_CHARS = 2_000_000;
const STDERR_TAIL_CHARS = 4_000;

export type CliOutput = { code: number | null; stdout: string; stderr: string };

export type CliRun = AttemptInput & {
  /** A temporary folder, removed afterwards. Also the process's working folder. */
  work: string;
  env: NodeJS.ProcessEnv;
  /** Starts the CLI with the prompt on stdin, and passes on each stdout line as it arrives. */
  run: (args: string[], onLine?: (line: string) => void) => Promise<CliOutput>;
};

/**
 * Sorts a CLI failure by its text. `stderr` is only matched, never shown,
 * because upstream logs may contain account details.
 */
export function cliFailure(
  provider: LocalProvider,
  model: string,
  detail: string,
  stderr: string,
): ProviderError {
  const context = { provider, model };
  const text = `${detail}\n${stderr}`;
  const name = provider === "codex-cli" ? "Codex" : "Gemini CLI";
  if (isLimitMessage(text)) return new ProviderRateLimitedError(context);
  if (/not logged in|log ?in|sign ?in|unauthori[sz]ed|\b40[13]\b|authenticat/iu.test(text))
    return new ProviderAuthError(
      `Sign in to ${name} again; it refused this account.`,
      context,
    );
  if (/model.{0,60}(not supported|not found|does not exist|unavailable)/iu.test(text))
    return new ProviderRejectedError(`${name} can't use the model ${model}.`, {
      ...context,
      modelUnavailable: true,
    });
  return new ProviderTransientError(
    detail
      ? `${name} could not finish the request: ${detail.slice(0, 300)}`
      : `${name} failed. Check its sign-in and account limits.`,
    context,
  );
}

export function createCliProvider({
  id,
  capabilities,
  defaultModel,
  attempt,
}: {
  id: LocalProvider;
  capabilities: ProviderCapabilities;
  /** Used when the config sets no model; some CLIs choose their own. */
  defaultModel: string;
  attempt: (run: CliRun) => Promise<ProviderReply>;
}): GenerationProvider {
  const label = id === "codex-cli" ? "Codex CLI" : "Gemini CLI";
  const preparedEntry = (model: string) => {
    const entry = cliEntrypoint(id);
    if (!entry)
      throw new ProviderAuthError(
        `Install and sign into ${label} first. See AI & settings.`,
        { provider: id, model },
      );
    if (/\.(cmd|bat|ps1)$/iu.test(entry))
      throw new ProviderRejectedError(
        "Use the CLI JavaScript entrypoint or native executable path, not a shell wrapper.",
        { provider: id, model },
      );
    return entry;
  };

  return {
    id,
    capabilities: () => capabilities,
    status: () => ({
      id,
      configured: !!cliEntrypoint(id),
      model: "Local account · sign-in required",
    }),
    async complete(request) {
      assertCanRun(id, capabilities, request);
      const config = resolveGenerationConfig({
        provider: id,
        task: request.task,
        stage: request.stage,
        reasoning: request.reasoning,
      });
      return runAttempts(
        { id, config, primaryModel: config.model ?? defaultModel, request },
        async (input) => {
          const entry = preparedEntry(input.model);
          const job = startJob(id, input.model, undefined, input.reasoning ?? undefined);
          const work = await mkdtemp(path.join(tmpdir(), "frenchprep-ai-"));
          const env = cliEnvironment();
          try {
            return await attempt({
              ...input,
              work,
              env,
              run: (args, onLine) =>
                new Promise<CliOutput>((resolve, reject) => {
                  const isJs = /\.[cm]?js$/iu.test(entry);
                  const child = spawn(
                    isJs ? process.execPath : entry,
                    isJs ? [entry, ...args] : args,
                    {
                      cwd: work,
                      env,
                      shell: false,
                      windowsHide: true,
                      stdio: ["pipe", "pipe", "pipe"],
                    },
                  );
                  job.child = child;
                  let stdout = "";
                  let stderr = "";
                  let pending = "";
                  let settled = false;
                  const abort = () => {
                    child.kill();
                    settle(new Error("The CLI call was stopped."));
                  };
                  const settle = (error?: Error, code: number | null = null) => {
                    if (settled) return;
                    settled = true;
                    input.signal.removeEventListener("abort", abort);
                    if (error) reject(error);
                    else resolve({ code, stdout, stderr });
                  };
                  input.signal.addEventListener("abort", abort, { once: true });
                  if (input.signal.aborted) return abort();
                  child.stdout.setEncoding("utf8");
                  child.stderr.setEncoding("utf8");
                  child.stdout.on("data", (chunk: string) => {
                    stdout += chunk;
                    if (stdout.length > MAX_OUTPUT_CHARS) {
                      child.kill();
                      settle(new Error(`${label} output exceeded the size limit.`));
                      return;
                    }
                    pending += chunk;
                    const lines = pending.split(/\r?\n/u);
                    pending = lines.pop() ?? "";
                    for (const line of lines) if (line) onLine?.(line);
                  });
                  child.stderr.on("data", (chunk: string) => {
                    stderr = (stderr + chunk).slice(-STDERR_TAIL_CHARS);
                  });
                  child.on("error", () =>
                    settle(
                      new Error(
                        `Could not launch ${label}. Check its installation in Settings.`,
                      ),
                    ),
                  );
                  child.on("close", (code) => {
                    if (job.cancelled) return settle(new GenerationCancelledError());
                    if (pending) onLine?.(pending);
                    pending = "";
                    settle(undefined, code);
                  });
                  child.stdin.on("error", () => {});
                  child.stdin.end(input.request.prompt);
                }),
            });
          } finally {
            endJob(job);
            // Windows can keep the working folder locked briefly after the child
            // exits. Cleanup must never discard a valid reply.
            await rm(work, {
              recursive: true,
              force: true,
              maxRetries: 5,
              retryDelay: 100,
            }).catch(() => {});
          }
        },
      );
    },
  };
}
