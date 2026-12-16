// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import "server-only";

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { randomUUID } from "node:crypto";

type AsrRequest = {
  audio: string;
  engine: string;
  model: string;
  language: string;
  latencyMode: string;
  device: string;
};

type Pending = { resolve: (value: Record<string, unknown>) => void; reject: (reason: Error) => void; timer: NodeJS.Timeout };
type WorkerState = { process: ChildProcessWithoutNullStreams | null; pending: Map<string, Pending>; stderr: string[] };

const globalForAsr = globalThis as typeof globalThis & { __frenchPrepAsrWorker?: WorkerState };
const state: WorkerState = globalForAsr.__frenchPrepAsrWorker ?? { process: null, pending: new Map<string, Pending>(), stderr: [] as string[] };
globalForAsr.__frenchPrepAsrWorker = state;

function pythonExecutable() {
  const configured = process.env.ASR_PYTHON_PATH || process.env.TTS_PYTHON_PATH;
  if (configured && existsSync(configured)) return configured;
  return "python";
}

function ensureWorker() {
  if (state.process && state.process.exitCode === null && !state.process.killed && state.process.stdin.writable) return state.process;
  const ffmpegPath = process.env.FFMPEG_PATH;
  const ffmpegDir = ffmpegPath && existsSync(ffmpegPath) ? path.dirname(ffmpegPath) : "";
  const worker = spawn(pythonExecutable(), [path.join(process.cwd(), "scripts", "asr_worker.py")], {
    cwd: process.cwd(),
    windowsHide: true,
    env: {
      ...process.env,
      PATH: ffmpegDir ? `${ffmpegDir}${path.delimiter}${process.env.PATH || ""}` : process.env.PATH,
      PYTHONUNBUFFERED: "1",
    },
  });
  state.process = worker;
  readline.createInterface({ input: worker.stdout }).on("line", (line) => {
    try {
      const message = JSON.parse(line) as { id?: string; result?: Record<string, unknown> };
      if (!message.id) return;
      const pending = state.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      state.pending.delete(message.id);
      pending.resolve(message.result ?? { success: false, error: "Empty ASR result" });
    } catch {
      // Third-party libraries may write progress lines to stdout; only JSON responses matter.
    }
  });
  worker.stderr.on("data", (chunk) => {
    state.stderr.push(String(chunk));
    if (state.stderr.length > 20) state.stderr.shift();
  });
  worker.on("exit", (code) => {
    state.process = null;
    const error = new Error(`Speech worker stopped (${code ?? "unknown"}). ${state.stderr.slice(-3).join(" ")}`);
    for (const pending of state.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    state.pending.clear();
  });
  return worker;
}

export function transcribeWithWorker(request: AsrRequest): Promise<Record<string, unknown>> {
  const worker = ensureWorker();
  const id = randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      state.pending.delete(id);
      reject(new Error("Speech recognition timed out."));
    }, 240_000);
    state.pending.set(id, { resolve, reject, timer });
    worker.stdin.write(`${JSON.stringify({ id, ...request })}\n`, (error) => {
      if (!error) return;
      clearTimeout(timer);
      state.pending.delete(id);
      reject(error);
    });
  });
}
