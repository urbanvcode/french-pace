// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { cliEntrypoint, cliEnvironment } from "./local-cli";

export type CodexLimits = { fiveHoursLeft: number | null; weekLeft: number | null };
const KEEP_MS = 5 * 60_000, WAIT_MS = 15_000;
let kept: { at: number; limits: CodexLimits | null } | null = null;

const left = (value: unknown) => {
  const used = (value as { usedPercent?: unknown } | null)?.usedPercent;
  return typeof used === "number" ? Math.max(0, 100 - used) : null;
};
/** What a reply of `account/rateLimits/read` says is left, in whole points: Codex gives no more than that. */
export function readLimits(result: unknown): CodexLimits | null {
  const limits = (result as { rateLimits?: { primary?: unknown; secondary?: unknown } } | null)?.rateLimits;
  if (!limits) return null;
  const read = { fiveHoursLeft: left(limits.primary), weekLeft: left(limits.secondary) };
  return read.fiveHoursLeft === null && read.weekLeft === null ? null : read;
}

/** The account's Codex limits, asked of the CLI. It uses no allowance. Null when they can't be read, which stops nothing. */
export async function codexLimits(fresh = false): Promise<CodexLimits | null> {
  if (process.env.FRENCHPREP_TEST_MODE) return null;
  if (!fresh && kept && Date.now() - kept.at < KEEP_MS) return kept.limits;
  const limits = await ask().catch(() => null);
  kept = { at: Date.now(), limits };
  return limits;
}

function ask() {
  return new Promise<CodexLimits | null>((resolve) => {
    const entry = cliEntrypoint("codex-cli");
    if (!entry || /\.(cmd|bat|ps1)$/iu.test(entry)) return resolve(null);
    const js = /\.[cm]?js$/iu.test(entry);
    const child = spawn(js ? process.execPath : entry, [...(js ? [entry] : []), "app-server", "--stdio"], { cwd: tmpdir(), env: cliEnvironment(), shell: false, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
    let pending = "", settled = false;
    const done = (value: CodexLimits | null) => { if (settled) return; settled = true; clearTimeout(timer); child.kill(); resolve(value); };
    const timer = setTimeout(() => done(null), WAIT_MS);
    const send = (message: object) => { if (child.stdin.writable) child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`); };
    child.stdin.on("error", () => {});
    child.on("error", () => done(null));
    child.on("close", () => done(null));
    child.stdout.on("data", (piece: Buffer) => {
      pending += piece;
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        let message: { id?: number; result?: unknown; error?: unknown };
        try { message = JSON.parse(line); } catch { continue; }
        if (message.id === 1) { send({ method: "initialized" }); send({ id: 2, method: "account/rateLimits/read" }); }
        if (message.id === 2) done(message.error ? null : readLimits(message.result));
      }
    });
    send({ id: 1, method: "initialize", params: { clientInfo: { name: "frenchprep", title: null, version: "2" }, capabilities: { experimentalApi: false, requestAttestation: false } } });
  });
}
