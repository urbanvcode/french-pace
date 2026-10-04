import "server-only";

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { randomUUID } from "node:crypto";

type TtsRequest = { text: string; engine: string; voice: string; speed: number; device: string; language: string; exaggeration?: number; cfgWeight?: number; output: string };
type Pending = { resolve: (value: Record<string, unknown>) => void; reject: (reason: Error) => void; timer: NodeJS.Timeout };
type WorkerState = { process: ChildProcessWithoutNullStreams | null; pending: Map<string, Pending>; stderr: string[] };
const globalForTts = globalThis as typeof globalThis & { __frenchPrepTtsWorkers?: Map<string, WorkerState> };
const workers = globalForTts.__frenchPrepTtsWorkers ?? new Map<string, WorkerState>();
globalForTts.__frenchPrepTtsWorkers = workers;

function pythonExecutable(engine: string) {
  if (engine.startsWith("qwen-")) {
    const configured = process.env.QWEN_TTS_PYTHON_PATH;
    if (configured && existsSync(configured)) return configured;
    const isolated = path.join(process.cwd(), "data", "venvs", "qwen3-tts", "Scripts", "python.exe");
    if (existsSync(isolated)) return isolated;
  }
  if (engine === "kokoro") {
    const configured = process.env.KOKORO_TTS_PYTHON_PATH;
    if (configured && existsSync(configured)) return configured;
  }
  const configured = process.env.TTS_PYTHON_PATH;
  if (configured && existsSync(configured)) return configured;
  if (engine === "kokoro" && process.env.LOCALAPPDATA) {
    // The configured GPU environment is Python 3.13, while the installed
    // Kokoro package is in the local Python 3.12 installation.
    const installed = path.join(process.env.LOCALAPPDATA, "Programs", "Miniconda3", "python.exe");
    if (existsSync(installed)) return installed;
  }
  const conda = "C:\\Users\\you\\AppData\\Local\\Miniconda3\\envs\\UmeAiRT\\python.exe";
  return existsSync(conda) ? conda : "python";
}

function ensureWorker(engine: string) {
  const executable = pythonExecutable(engine);
  const key = `${engine.startsWith("qwen-") ? "qwen" : "default"}:${executable}`;
  const state = workers.get(key) ?? { process: null, pending: new Map<string, Pending>(), stderr: [] };
  workers.set(key, state);
  if (state.process && state.process.exitCode === null && !state.process.killed && state.process.stdin.writable) return { worker: state.process, state };
  const modelCache = path.join(process.cwd(), "data", "models", "qwen3-tts", "huggingface");
  const worker = spawn(executable, [path.join(process.cwd(), "scripts", "tts_worker.py")], {
    cwd: process.cwd(),
    windowsHide: true,
    env: {
      ...process.env,
      PYTHONUNBUFFERED: "1",
      ...(engine.startsWith("qwen-") ? { HF_HOME: modelCache, HUGGINGFACE_HUB_CACHE: path.join(modelCache, "hub") } : {}),
    },
  });
  state.process = worker;
  readline.createInterface({ input: worker.stdout }).on("line", (line) => {
    try {
      const message = JSON.parse(line) as { id?: string; result?: Record<string, unknown> };
      if (!message.id) return;
      const pending = state.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer); state.pending.delete(message.id); pending.resolve(message.result ?? { success: false, error: "Empty TTS result" });
    } catch {}
  });
  worker.stderr.on("data", (chunk) => { state.stderr.push(String(chunk)); if (state.stderr.length > 20) state.stderr.shift(); });
  worker.on("exit", (code) => {
    state.process = null;
    const error = new Error(`Speech synthesis worker stopped (${code ?? "unknown"}). ${state.stderr.slice(-3).join(" ")}`);
    for (const pending of state.pending.values()) { clearTimeout(pending.timer); pending.reject(error); }
    state.pending.clear();
  });
  return { worker, state };
}

export function synthesizeWithWorker(request: TtsRequest): Promise<Record<string, unknown>> {
  const { worker, state } = ensureWorker(request.engine);
  const id = randomUUID();
  return new Promise((resolve, reject) => {
    const timeout = request.engine.startsWith("qwen-") ? 1_800_000 : 300_000;
    const timer = setTimeout(() => { state.pending.delete(id); reject(new Error("Speech synthesis timed out.")); }, timeout);
    state.pending.set(id, { resolve, reject, timer });
    worker.stdin.write(`${JSON.stringify({ id, ...request })}\n`, (error) => {
      if (!error) return;
      clearTimeout(timer); state.pending.delete(id); reject(error);
    });
  });
}
