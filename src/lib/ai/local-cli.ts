import { AsyncLocalStorage } from "node:async_hooks";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  codexModelFor,
  codexReasoningFor,
  type GenerationTask,
  type CodexReasoning,
} from "./generation-policy";
import { resolveGenerationConfig } from "../generation/config";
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
export function extractCliResponse(provider: LocalProvider, stdout: string) {
  if (provider === "gemini-cli") {
    const result = JSON.parse(stdout);
    if (result.error || typeof result.response !== "string")
      throw new Error("Gemini CLI did not return a response.");
    return result.response;
  }
  let answer = "";
  let completed = false;
  let issue = "";
  const failure = (detail: string) =>
    new Error(
      detail
        ? `Codex n’a pas pu terminer la demande : ${detail.slice(0, 300)}`
        : "Codex could not complete the request. Check your login and account limits.",
    );
  for (const line of stdout.split(/\r?\n/).filter(Boolean)) {
    const event = JSON.parse(line);
    const detail = String(event.error?.message || event.message || "");
    if (event.type === "turn.failed") throw failure(detail || issue);
    // Codex reports transient stream retries ("Reconnecting… 1/5") as error
    // events and then completes the turn; only an unfinished turn fails.
    if (event.type === "error") issue = detail || issue;
    if (event.type === "turn.completed") completed = true;
    if (event.type === "item.completed" && event.item?.type === "agent_message")
      answer = event.item.text;
  }
  if (issue && !(completed && answer)) throw failure(issue);
  if (!answer) throw new Error("Codex returned no final answer.");
  return answer;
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
export async function generateWithCli(
  provider: LocalProvider,
  prompt: string,
  task?: GenerationTask,
  signal?: AbortSignal,
) {
  if (signal?.aborted) throw new Error("Génération annulée.");
  const entry = cliEntrypoint(provider);
  if (!entry)
    throw new Error(
      `Install and sign into ${provider === "gemini-cli" ? "Gemini CLI" : "Codex CLI"} first. See AI & settings.`,
    );
  if (/\.(cmd|bat|ps1)$/i.test(entry))
    throw new Error(
      "Use the CLI JavaScript entrypoint or native executable path, not a shell wrapper.",
    );
  const reasoning =
    provider === "codex-cli" ? codexReasoningFor(task) : undefined;
  const job = startJob(
    provider,
    provider === "codex-cli" ? codexModelFor(task) : "Gemini CLI",
    undefined,
    reasoning,
  );
  let work: string | undefined;
  try {
    work = await mkdtemp(path.join(tmpdir(), "frenchprep-ai-"));
    const env = cliEnvironment();
    if (provider === "gemini-cli") await writeGeminiSandbox(work, env);
    const args = cliArgs(provider, job.model, reasoning);
    const isJs = /\.[cm]?js$/i.test(entry);
    const stdout = await new Promise<string>((resolve, reject) => {
      if (signal?.aborted || job.cancelled) {
        reject(new Error("Génération annulée."));
        return;
      }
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
      let output = "";
      let settled = false;
      const abort = () => {
        child.kill();
        finish(new Error("Génération annulée."));
      };
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", abort);
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(output);
      };
      const timer = setTimeout(() => {
        child.kill();
        finish(
          new Error(
            "Local AI timed out. Try a shorter lesson or check your CLI login.",
          ),
        );
      }, resolveGenerationConfig({ provider, task }).timeoutMs);
      signal?.addEventListener("abort", abort, { once: true });
      child.stdout.on("data", (chunk) => {
        output += chunk.toString();
        if (output.length > 2_000_000) {
          child.kill();
          finish(new Error("Local AI response exceeded the size limit."));
        }
      });
      // Consume stderr but do not return it; upstream logs may contain account details.
      child.stderr.on("data", () => {});
      child.on("error", () =>
        finish(
          new Error(
            "Could not launch the local AI tool. Check its installation in Settings.",
          ),
        ),
      );
      child.on("close", (code) => {
        if (job.cancelled) {
          return finish(new Error("Local AI request was cancelled."));
        }
        if (code === 0) {
          return finish();
        }
        if (output) {
          for (const line of output.split(/\r?\n/).filter(Boolean)) {
            try {
              const event = JSON.parse(line);
              const msg = event.error?.message || event.message;
              if (
                msg &&
                (event.type === "turn.failed" || event.type === "error")
              ) {
                return finish(new Error(msg));
              }
            } catch {}
          }
        }
        return finish(
          new Error(
            "Local AI failed. Sign in using the CLI, check account quota, and use a current CLI version.",
          ),
        );
      });
      child.stdin.on("error", () => {});
      child.stdin.end(prompt);
    });
    return extractCliResponse(provider, stdout);
  } finally {
    endJob(job);
    if (work)
      // Windows can keep the CLI working directory locked briefly after the
      // child exits. Cleanup must never discard a valid model response.
      await rm(work, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 100,
      }).catch(() => {});
  }
}
