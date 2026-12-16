// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import "server-only";
import type { ListeningWorkerProgress } from "../listening-audio";

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { appPath, localEnvPath } from "../runtime-paths";

type TtsRequest = {
  scope?: "lab";
  text: string;
  engine: string;
  voice: string;
  speed: number;
  device: string;
  language: string;
  exaggeration?: number;
  cfgWeight?: number;
  pitch?: number;
  instruct?: string;
  audioPrompt?: string;
  labControl?: { steady: boolean; take: number };
  output: string;
};
type Pending = {
  onProgress?: (progress: ListeningWorkerProgress) => void;
  resolve: (value: Record<string, unknown>) => void;
  reject: (reason: Error) => void;
  timer: NodeJS.Timeout;
};
type WorkerState = {
  process: ChildProcessWithoutNullStreams | null;
  pending: Map<string, Pending>;
  stderr: string[];
};
const globalForTts = globalThis as typeof globalThis & {
  __frenchPrepTtsWorkers?: Map<string, WorkerState>;
};
const workers =
  globalForTts.__frenchPrepTtsWorkers ?? new Map<string, WorkerState>();
globalForTts.__frenchPrepTtsWorkers = workers;

function speechEnv(name: string) {
  try {
    const text = readFileSync(localEnvPath(), "utf8");
    const value = text.match(new RegExp(`^${name}=(.*)$`, "m"))?.[1].trim();
    if (value) return value.replace(/^(["'])(.*)\1$/, "$2");
  } catch {}
  return process.env[name];
}

export function speechPythonExecutable(engine: string) {
  const dedicated = speechEnv(
    `${engine.toUpperCase().replace(/-/g, "_")}_TTS_PYTHON_PATH`,
  );
  if (dedicated && existsSync(dedicated)) return dedicated;
  if (engine.startsWith("qwen-") || engine === "bark") {
    const configured = process.env.QWEN_TTS_PYTHON_PATH;
    if (configured && existsSync(configured)) return configured;
    const isolated = appPath(
      "data",
      "venvs",
      "qwen3-tts",
      "Scripts",
      "python.exe",
    );
    if (existsSync(isolated)) return isolated;
  }
  if (engine === "kokoro") {
    const configured = process.env.KOKORO_TTS_PYTHON_PATH;
    if (configured && existsSync(configured)) return configured;
  }
  const configured = speechEnv("TTS_PYTHON_PATH");
  if (configured && existsSync(configured)) return configured;
  if (engine === "kokoro" && process.env.LOCALAPPDATA) {
    // The configured GPU environment is Python 3.13, while the installed
    // Kokoro package is in the local Python 3.12 installation.
    const installed = path.join(
      process.env.LOCALAPPDATA,
      "Programs",
      "Miniconda3",
      "python.exe",
    );
    if (existsSync(installed)) return installed;
  }
  return "python";
}

function ensureWorker(engine: string, scope: "activity" | "lab" = "activity") {
  const revision = createHash("sha256")
    .update(readFileSync(path.join(process.cwd(), "scripts", "tts_engine.py")))
    .update(readFileSync(path.join(process.cwd(), "scripts", "tts_worker.py")))
    .digest("hex")
    .slice(0, 12);
  const prefix = `${scope}:utf8-v8-${revision}:`;
  // Development reloads keep globals alive. Retire idle workers from the old
  // protocol so the encoding repair also releases their resident GPU models.
  for (const [oldKey, oldState] of workers) {
    const oldScope = oldKey.startsWith("lab:") ? "lab" : "activity";
    if (
      oldScope === scope &&
      !oldKey.startsWith(prefix) &&
      oldState.pending.size === 0
    ) {
      workers.delete(oldKey);
      oldState.process?.kill();
    }
  }
  const executable = speechPythonExecutable(engine);
  const key = `${prefix}${engine}:${executable}`;
  const state = workers.get(key) ?? {
    process: null,
    pending: new Map<string, Pending>(),
    stderr: [],
  };
  workers.set(key, state);
  if (
    state.process &&
    state.process.exitCode === null &&
    !state.process.killed &&
    state.process.stdin.writable
  )
    return { worker: state.process, state };
  const modelCache = appPath(
    "data",
    "models",
    "qwen3-tts",
    "huggingface",
  );
  const worker = spawn(
    executable,
    [path.join(process.cwd(), "scripts", "tts_worker.py")],
    {
      cwd: process.cwd(),
      windowsHide: true,
      env: {
        ...process.env,
        PYTHONUNBUFFERED: "1",
        PYTHONIOENCODING: "utf-8",
        ...(engine.startsWith("qwen-") || engine === "bark"
          ? {
              HF_HOME:
                engine === "bark"
                  ? appPath("data/models/bark/huggingface")
                  : modelCache,
              HUGGINGFACE_HUB_CACHE:
                engine === "bark"
                  ? appPath("data/models/bark/huggingface/hub")
                  : path.join(modelCache, "hub"),
            }
          : {}),
      },
    },
  );
  state.process = worker;
  readline.createInterface({ input: worker.stdout }).on("line", (line) => {
    try {
      const message = JSON.parse(line) as {
        id?: string;
        result?: Record<string, unknown>;
        progress?: ListeningWorkerProgress;
      };
      if (!message.id) return;
      const pending = state.pending.get(message.id);
      if (!pending) return;
      if (message.progress) {
        try {
          pending.onProgress?.(message.progress);
        } catch {}
        return;
      }
      clearTimeout(pending.timer);
      state.pending.delete(message.id);
      pending.resolve(
        message.result ?? { success: false, error: "Empty TTS result" },
      );
    } catch {}
  });
  worker.stderr.on("data", (chunk) => {
    state.stderr.push(String(chunk));
    if (state.stderr.length > 20) state.stderr.shift();
  });
  worker.on("exit", (code) => {
    state.process = null;
    const error = new Error(
      `Speech synthesis worker stopped (${code ?? "unknown"}). ${state.stderr.slice(-3).join(" ")}`,
    );
    for (const pending of state.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    state.pending.clear();
  });
  return { worker, state };
}

export function synthesizeWithWorker(
  request: TtsRequest,
  onProgress?: (progress: ListeningWorkerProgress) => void,
): Promise<Record<string, unknown>> {
  const { worker, state } = ensureWorker(request.engine, request.scope);
  const id = randomUUID();
  return new Promise((resolve, reject) => {
    const timeout = request.engine.startsWith("qwen-") ? 1_800_000 : 300_000;
    const timer = setTimeout(() => {
      state.pending.delete(id);
      reject(new Error("Speech synthesis timed out."));
    }, timeout);
    state.pending.set(id, { resolve, reject, timer, onProgress });
    worker.stdin.write(`${JSON.stringify({ id, ...request })}\n`, (error) => {
      if (!error) return;
      clearTimeout(timer);
      state.pending.delete(id);
      reject(error);
    });
  });
}

/** Lab comparisons release only idle models; active activity speech is preserved. */
export function releaseIdleSpeechWorkers() {
  for (const [key, state] of workers) {
    if (key.startsWith("lab:") && state.pending.size === 0) {
      workers.delete(key);
      state.process?.kill();
    }
  }
}
