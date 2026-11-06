// Measures how many Codex calls on the Luna model can run at once. It spends quota, so it
// needs FRENCHPREP_LIVE_EVAL=1. It spawns the real Codex CLI directly, so the app's call
// limits (maxParallelCalls) do not apply. Prompts are made-up text; replies are never stored.
// Run with: FRENCHPREP_LIVE_EVAL=1 node --import tsx scripts/codex-parallel-test.mts [--dry]
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { cliArgs, cliEntrypoint, codexModelFor } from "../src/lib/ai/local-cli";
import { codexAnswer } from "./codex-answer";

const dry = process.argv.includes("--dry");
if (process.env.FRENCHPREP_LIVE_EVAL !== "1" && !dry) {
  console.error("This spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it.");
  process.exit(2);
}

const MAX_MS = 45 * 60_000;
const GAP_MS = 6_000;
const CALL_TIMEOUT_MS = 180_000;
const LEVELS = [1, 2, 3, 4, 5, 6];
const longOutput = process.argv.includes("--long-output"); // second pass: realistic reply length, 1 round per level
const SIZES = (longOutput ? { long: 8_000 } : { short: 300, medium: 8_000, large: 39_000 }) as Record<string, number>;
const MAX_CALLS = longOutput ? 24 : 150; // 150 in total over both passes; the first pass used 126
type Size = string;
const ROUNDS_PER_LEVEL: Record<string, number> = { short: 1, medium: 4, large: 1, long: 1 };

const model = codexModelFor();
if (!/luna/i.test(model)) {
  console.error(`Refusing to run: model is "${model}", not Luna.`);
  process.exit(3);
}
console.log(`Model used: ${model}`);
const entry = cliEntrypoint("codex-cli");
if (!entry) throw new Error("Codex CLI not found.");

const words = "maison voisin lumière jardin marché train rivière fenêtre musique voyage cuisine bureau livre ville matin soir chemin pluie vent montagne village café école projet réunion histoire question réponse famille travail saison couleur silence".split(" ");
function madeUpText(chars: number, seed: number) {
  let state = seed * 9301 + 49297;
  const next = () => ((state = (state * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  let out = "";
  while (out.length < chars) {
    const n = 6 + Math.floor(next() * 8);
    const sentence = Array.from({ length: n }, () => words[Math.floor(next() * words.length)]).join(" ");
    out += sentence[0].toUpperCase() + sentence.slice(1) + ". ";
  }
  return out.slice(0, chars);
}
function promptFor(size: Size, seed: number) {
  const body = SIZES[size] <= 300 ? "" : `Texte de contexte inventé (à ignorer sauf pour compter) :\n${madeUpText(SIZES[size], seed)}\n\n`;
  if (longOutput)
    return `${body}Écris un texte français de niveau B1 d’environ 450 mots sur un sujet de ton choix, puis cinq QCM à quatre options. Retourne uniquement un objet JSON : {"text":"...","questions":[{"question":"...","options":["...","...","...","..."],"correctIndex":0}]}`;
  return `${body}Réponds uniquement avec un petit objet JSON : {"theme":"un mot","sentences":3}. Rien d’autre.`;
}

type Call = {
  level: number; size: Size; round: number; index: number; chars: number;
  firstEventMs: number | null; totalMs: number; outcome: "ok" | "error";
  errorCategory?: "usage-limit" | "timeout" | "launch" | "no-answer" | "other";
};
const children = new Set<ChildProcess>();
let used = 0;
let usageLimitHit = false;

function runOne(level: number, size: Size, round: number, index: number) {
  return new Promise<Call>((resolve) => {
    const prompt = promptFor(size, Math.floor(Math.random() * 1e6));
    const work = mkdtempSync(path.join(tmpdir(), "frenchprep-par-"));
    const env = { ...process.env };
    for (const key of ["OPENAI_API_KEY", "CODEX_API_KEY"]) delete env[key];
    const started = Date.now();
    let first: number | null = null;
    let stdout = "";
    let timedOut = false;
    const child = spawn(entry!, cliArgs("codex-cli", model, "medium"), { cwd: work, env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    children.add(child);
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, CALL_TIMEOUT_MS);
    child.stdout.on("data", (chunk) => { first ??= Date.now() - started; stdout += chunk.toString(); });
    child.stderr.on("data", () => {});
    const finish = (launchFailed: boolean) => {
      clearTimeout(timer);
      children.delete(child);
      let category: Call["errorCategory"];
      if (launchFailed) category = "launch";
      else if (timedOut) category = "timeout";
      else {
        try { codexAnswer(stdout); }
        catch (failure) {
          const message = (failure instanceof Error ? failure.message : "") + stdout.slice(-3000);
          category = /usage limit|rate.?limit|quota|too many requests|429|limit reached|try again at/i.test(message) ? "usage-limit" : /No answer|did not/i.test(message) ? "no-answer" : "other";
        }
      }
      if (category === "usage-limit") usageLimitHit = true;
      rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelayMs: 100 } as never);
      resolve({ level, size, round, index, chars: prompt.length, firstEventMs: first, totalMs: Date.now() - started, outcome: category ? "error" : "ok", ...(category ? { errorCategory: category } : {}) });
    };
    child.on("error", () => finish(true));
    child.on("close", () => finish(false));
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);
  });
}

// Build and shuffle the rounds so time of day does not line up with a level.
const rounds: { level: number; size: Size; round: number }[] = [];
for (const size of Object.keys(SIZES))
  for (const level of LEVELS) for (let r = 1; r <= ROUNDS_PER_LEVEL[size]; r++) rounds.push({ level, size, round: r });
for (let i = rounds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rounds[i], rounds[j]] = [rounds[j], rounds[i]]; }
const planned = rounds.reduce((sum, r) => sum + r.level, 0);
console.log(`${rounds.length} rounds, ${planned} calls planned (budget ${MAX_CALLS}).`);
if (planned > MAX_CALLS) throw new Error("Plan exceeds call budget.");
if (dry) { console.log(rounds.map((r) => `${r.size}x${r.level}`).join(" ")); process.exit(0); }

const startedAt = Date.now();
const results: (Call & { roundWallMs: number; startedAtMs: number })[] = [];
let stopReason = "completed";
for (const r of rounds) {
  if (Date.now() - startedAt > MAX_MS) { stopReason = "time budget reached"; break; }
  if (used + r.level > MAX_CALLS) { stopReason = "call budget reached"; break; }
  const t0 = Date.now();
  used += r.level;
  const calls = await Promise.all(Array.from({ length: r.level }, (_, i) => runOne(r.level, r.size, r.round, i + 1)));
  const wall = Date.now() - t0;
  for (const c of calls) results.push({ ...c, roundWallMs: wall, startedAtMs: t0 - startedAt });
  console.log(`${r.size} x${r.level} round ${r.round}: wall ${(wall / 1000).toFixed(1)}s, ` + calls.map((c) => c.outcome === "ok" ? `${(c.totalMs / 1000).toFixed(0)}s` : `ERR:${c.errorCategory}`).join(" "));
  if (usageLimitHit) { stopReason = "USAGE LIMIT hit — stopped at once"; for (const c of children) c.kill(); break; }
  await new Promise((resolve) => setTimeout(resolve, GAP_MS));
}

const directory = path.resolve("data/eval-reports");
mkdirSync(directory, { recursive: true });
const file = path.join(directory, `codex-parallel-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ model, stopReason, callsUsed: used, elapsedMs: Date.now() - startedAt, startedAt: new Date(startedAt).toISOString(), calls: results }, null, 2));
console.log(`Stopped: ${stopReason}. ${used} calls. Saved ${file}`);
process.exit(0);
