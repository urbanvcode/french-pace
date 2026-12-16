// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { GenerationCancelledError } from "../generation/providers/errors";
import { codexReasoningFor, type GenerationTask } from "./generation-policy";
import { cliEntrypoint, cliEnvironment, codexModelFor, endJob, startJob } from "./local-cli";

/**
 * One Codex reply that arrives as it is written. `codex exec --json` sends the reply only when it is
 * finished; the same CLI's `app-server` mode sends it in small pieces (`item/agentMessage/delta`),
 * spoken over stdin and stdout in JSON-RPC. Used only where a caller asks for the text as it comes (the
 * tutor); every other call keeps `exec`.
 *
 * Fails with `CodexStreamError` for anything the caller may answer with the ordinary call instead.
 */
export class CodexStreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CodexStreamError";
  }
}

/** The same settings as `cliArgs` gives `exec`, as far as `app-server` takes them. */
export function appServerArgs(reasoning: string) {
  return [
    "app-server",
    "--config",
    `model_reasoning_effort="${reasoning}"`,
    "--config",
    'approval_policy="never"',
    "--config",
    'web_search="disabled"',
    ...["shell_tool", "unified_exec", "apps", "hooks", "multi_agent", "remote_plugin"].flatMap((f) => ["--disable", f]),
    "--stdio",
  ];
}

type Message = { id?: number | string; method?: string; params?: Record<string, unknown>; result?: unknown; error?: unknown };

export type CodexStreamOptions = {
  task?: GenerationTask;
  signal?: AbortSignal;
  /** The whole reply so far, each time a piece arrives. */
  onText: (soFar: string) => void;
};

const spawnServer = (entry: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): ChildProcessWithoutNullStreams => {
  const isJs = /\.[cm]?js$/iu.test(entry);
  return spawn(isJs ? process.execPath : entry, isJs ? [entry, ...args] : args, {
    cwd,
    env,
    shell: false,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
};

export async function streamCodexReply(prompt: string, options: CodexStreamOptions): Promise<string> {
  const entry = cliEntrypoint("codex-cli");
  if (!entry || /\.(cmd|bat|ps1)$/iu.test(entry)) throw new CodexStreamError("no entrypoint");
  const model = codexModelFor(options.task);
  const reasoning = codexReasoningFor(options.task);
  // Registered as the CLI's own calls are, so Stop all and the job list reach it.
  const job = startJob("codex-cli", model, undefined, reasoning);
  const work = await mkdtemp(path.join(tmpdir(), "frenchprep-ai-"));
  try {
    return await talk(entry, prompt, model, reasoning, work, options, job);
  } finally {
    endJob(job);
    await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
  }
}

function talk(
  entry: string,
  prompt: string,
  model: string,
  reasoning: string,
  work: string,
  options: CodexStreamOptions,
  job: ReturnType<typeof startJob>,
) {
  return new Promise<string>((resolve, reject) => {
    const child = spawnServer(entry, appServerArgs(reasoning), work, cliEnvironment());
    job.child = child;
    const waiting = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
    let next = 0;
    let text = "";
    let pending = "";
    let settled = false;
    const settle = (error: Error | null, value = "") => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener("abort", abort);
      for (const item of waiting.values()) item.reject(new CodexStreamError("closed"));
      waiting.clear();
      child.kill();
      if (error) reject(error);
      else resolve(value);
    };
    const abort = () => settle(new GenerationCancelledError());
    if (options.signal?.aborted) return abort();
    options.signal?.addEventListener("abort", abort, { once: true });

    const write = (message: object) => {
      if (!child.stdin.writable) return;
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    };
    const request = (method: string, params: unknown) =>
      new Promise<unknown>((done, fail) => {
        const id = ++next;
        waiting.set(id, { resolve: done, reject: fail });
        write({ id, method, params });
      });

    const onMessage = (message: Message) => {
      if (typeof message.id === "number" && !message.method) {
        const item = waiting.get(message.id);
        if (!item) return;
        waiting.delete(message.id);
        if (message.error) item.reject(new CodexStreamError(JSON.stringify(message.error).slice(0, 300)));
        else item.resolve(message.result);
        return;
      }
      // The server asks before running a tool. Nothing here may run, so every request is refused.
      if (message.id !== undefined && message.method) {
        write({ id: message.id, result: { decision: "decline" } });
        return;
      }
      if (message.method === "item/agentMessage/delta") {
        const delta = message.params?.delta;
        if (typeof delta !== "string" || !delta) return;
        text += delta;
        options.onText(text);
        return;
      }
      if (message.method === "turn/completed") {
        const turn = message.params?.turn as { status?: string; error?: { message?: string } | null } | undefined;
        if (turn?.status === "completed" && text) settle(null, text);
        else settle(new CodexStreamError(turn?.error?.message || `turn ${turn?.status ?? "ended"}`));
      }
    };

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      pending += chunk;
      const lines = pending.split(/\r?\n/u);
      pending = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          onMessage(JSON.parse(line) as Message);
        } catch {
          // A line that isn't JSON-RPC is the server's own log.
        }
      }
    });
    child.stderr.on("data", () => {});
    child.stdin.on("error", () => {});
    child.on("error", () => settle(new CodexStreamError("could not launch")));
    child.on("close", () => {
      if (job.cancelled) settle(new GenerationCancelledError());
      else settle(new CodexStreamError("closed before the reply ended"));
    });

    void (async () => {
      await request("initialize", {
        clientInfo: { name: "frenchprep", title: null, version: "2" },
        capabilities: { experimentalApi: false, requestAttestation: false },
      });
      write({ method: "initialized" });
      const started = (await request("thread/start", {
        model,
        sandbox: "read-only",
        approvalPolicy: "never",
        ephemeral: true,
        cwd: work,
      })) as { thread?: { id?: string } } | null;
      const threadId = started?.thread?.id;
      if (!threadId) throw new CodexStreamError("no thread");
      await request("turn/start", { threadId, input: [{ type: "text", text: prompt, text_elements: [] }] });
    })().catch((error: unknown) =>
      settle(error instanceof Error ? error : new CodexStreamError(String(error))),
    );
  });
}
