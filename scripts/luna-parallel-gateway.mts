// Real-length Codex calls on gpt-6-luna, 4 at once, through the app's own gateway (the merged
// call limit and stall backoff apply). It spends a little quota, so it needs
// FRENCHPREP_LIVE_EVAL=1, and it refuses any model or provider other than Luna on Codex.
// No audio, no Gemini. Prompts are made-up text of about 8,000 characters; the reply is about
// 450 words plus 5 quiz questions, the "long pass" of private/docs/overhaul/LUNA-LIMIT.md.
// Replies are never stored: only sizes, timings and error categories.
// It stops at the first usage-limit error or after repeated failures, and never retries.
// Run with: FRENCHPREP_LIVE_EVAL=1 node --import tsx scripts/luna-parallel-gateway.mts [--rounds 6] [--dry]
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { generate } from "../src/lib/ai/client";
import { codexModelFor, codexReasoningFor } from "../src/lib/ai/generation-policy";
import { parseGeneratedJson } from "../src/lib/ai/parse-generated-json";
import { onGenerationCall, type GenerationCallRecord } from "../src/lib/ai/telemetry";
import { callLimit } from "../src/lib/generation/providers/call-limits";
import { sharedQueueSettings } from "../src/lib/generation/runner/jobs";

const PROVIDER = "codex-cli" as const;
const MODEL = "gpt-6-luna";
const FEATURE = "connection-test" as const;
const AT_ONCE = 4;
const PROMPT_CHARS = 8_000;
const GAP_MS = 6_000;
const CALL_TIMEOUT_MS = 180_000;
// The same definition as call-limits.ts: over 3x the median of earlier calls and over 30 s,
// once 5 calls have been seen.
const STALL_RATIO = 3;
const STALL_MIN_MS = 30_000;
const STALL_MIN_SAMPLES = 5;

const dry = process.argv.includes("--dry");
const roundsIndex = process.argv.indexOf("--rounds");
const ROUNDS = roundsIndex > 0 ? Math.max(1, Number(process.argv[roundsIndex + 1]) || 6) : 6;

if (process.env.FRENCHPREP_LIVE_EVAL !== "1" && !dry) {
  console.error("This spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it.");
  process.exit(2);
}
const model = codexModelFor("general");
if (model !== MODEL) {
  console.error(`Refusing: Codex is set to "${model}", not ${MODEL}.`);
  process.exit(2);
}
// For this script only: the flag is read per call, and this process exits when done.
if (!dry) process.env.FRENCHPREP_BLOCK_AI = "0";

const words =
  "maison voisin lumière jardin marché train rivière fenêtre musique voyage cuisine bureau livre ville matin soir chemin pluie vent montagne village café école projet réunion histoire question réponse famille travail saison couleur silence".split(
    " ",
  );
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
// `extra` makes each prompt's length unique, so telemetry records can be matched to their call.
function prompt(seed: number, extra = 0) {
  return `Texte de contexte inventé (à ignorer sauf pour compter) :\n${madeUpText(PROMPT_CHARS + extra, seed)}\n\nÉcris un texte français de niveau B1 d’environ 450 mots sur un sujet de ton choix, puis cinq QCM à quatre options. Retourne uniquement un objet JSON : {"text":"...","questions":[{"question":"...","options":["...","...","...","..."],"correctIndex":0}]}`;
}
if (dry) {
  console.log(`Dry run: model ${model}, ${ROUNDS} rounds of ${AT_ONCE}, prompt ${prompt(1).length} chars.`);
  process.exit(0);
}

type Call = {
  round: number;
  index: number;
  wallMs: number;
  queueWaitMs: number | null;
  durationMs: number | null;
  promptChars: number;
  outputChars: number | null;
  replyWords: number | null;
  replyQuestions: number | null;
  outcome: "ok" | "error";
  errorKind?: string;
  errorCategory?: "usage-limit" | "timeout" | "other";
  stall?: boolean;
};
const records: GenerationCallRecord[] = [];
onGenerationCall((record) => records.push(record));

const results: Call[] = [];
const roundSummaries: Record<string, unknown>[] = [];
const samples: number[] = []; // durations of calls that were not stalls, in the order they finished
let stopReason = "completed";
const startedAt = Date.now();

function isStall(durationMs: number) {
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const stalled =
    sorted.length >= STALL_MIN_SAMPLES && durationMs > STALL_MIN_MS && durationMs > STALL_RATIO * median;
  if (!stalled) samples.push(durationMs);
  return stalled;
}

async function runOne(round: number, index: number): Promise<Call> {
  const text = prompt(round * 100 + index + Math.floor(Math.random() * 1e6), round * 10 + index);
  const before = records.length;
  const started = Date.now();
  try {
    const reply = await generate(PROVIDER, text, { feature: FEATURE, json: false, timeoutMs: CALL_TIMEOUT_MS });
    const record = records.slice(before).find((r) => r.promptChars === text.length);
    let replyWords: number | null = null;
    let replyQuestions: number | null = null;
    try {
      // The app's own recovery for stray closers and prose around the JSON, as real generation uses.
      const parsed = parseGeneratedJson(reply) as { text?: string; questions?: unknown[] };
      replyWords = (parsed.text ?? "").trim().split(/\s+/u).filter(Boolean).length;
      replyQuestions = Array.isArray(parsed.questions) ? parsed.questions.length : 0;
    } catch {
      /* sizes only; an unreadable reply is reported as null */
    }
    return {
      round, index, wallMs: Date.now() - started, queueWaitMs: record?.queueWaitMs ?? null,
      durationMs: record?.durationMs ?? null, promptChars: text.length, outputChars: reply.length,
      replyWords, replyQuestions, outcome: "ok",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const record = records.slice(before).find((r) => r.promptChars === text.length);
    const usageLimit = record?.errorKind === "rate_limit" || /429|quota|rate.?limit|usage limit|limit/iu.test(message);
    return {
      round, index, wallMs: Date.now() - started, queueWaitMs: record?.queueWaitMs ?? null,
      durationMs: record?.durationMs ?? null, promptChars: text.length, outputChars: null,
      replyWords: null, replyQuestions: null, outcome: "error", errorKind: record?.errorKind,
      errorCategory: usageLimit ? "usage-limit" : record?.errorKind === "timeout" ? "timeout" : "other",
    };
  }
}

const settings = await sharedQueueSettings();
console.log(
  JSON.stringify({
    model, reasoning: codexReasoningFor("general"), roundsPlanned: ROUNDS, atOnce: AT_ONCE,
    providerCallLimit: callLimit(PROVIDER), queueMaxConcurrent: settings.maxConcurrent,
  }),
);
let failedRounds = 0;
for (let round = 1; round <= ROUNDS; round++) {
  const limitBefore = callLimit(PROVIDER);
  const roundStart = Date.now();
  const calls = await Promise.all(Array.from({ length: AT_ONCE }, (_, i) => runOne(round, i + 1)));
  const wallMs = Date.now() - roundStart;
  // Judge stalls in finishing order, as the gateway does, on the call's own run time.
  for (const call of [...calls].sort((a, b) => (a.durationMs ?? a.wallMs) - (b.durationMs ?? b.wallMs)))
    if (call.outcome === "ok") call.stall = isStall(call.durationMs ?? call.wallMs);
  results.push(...calls);
  const ok = calls.filter((c) => c.outcome === "ok");
  const times = ok.map((c) => (c.durationMs ?? c.wallMs) / 1000).sort((a, b) => a - b);
  const errors = calls.filter((c) => c.outcome === "error");
  const limitAfter = callLimit(PROVIDER);
  const summary = {
    round, wallS: +(wallMs / 1000).toFixed(1), callTimesS: times.map((t) => +t.toFixed(1)),
    queueWaitMaxS: +(Math.max(0, ...calls.map((c) => c.queueWaitMs ?? 0)) / 1000).toFixed(1),
    stalls: calls.filter((c) => c.stall).length, callLimitBefore: limitBefore, callLimitAfter: limitAfter,
    backoffFired: limitAfter < limitBefore || limitAfter < 4,
    errors: errors.map((c) => ({ category: c.errorCategory, kind: c.errorKind })),
    replyWords: ok.map((c) => c.replyWords), replyQuestions: ok.map((c) => c.replyQuestions),
  };
  roundSummaries.push(summary);
  console.log(JSON.stringify(summary));
  if (errors.some((c) => c.errorCategory === "usage-limit")) {
    stopReason = "usage-limit error";
    break;
  }
  failedRounds = errors.length ? failedRounds + 1 : 0;
  if (errors.length >= 2 || failedRounds >= 2) {
    stopReason = "repeated failures";
    break;
  }
  if (round < ROUNDS) await new Promise((resolve) => setTimeout(resolve, GAP_MS));
}
const directory = path.resolve("data/eval-reports");
mkdirSync(directory, { recursive: true });
const file = path.join(directory, `luna-gateway-${new Date(startedAt).toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(
  file,
  JSON.stringify(
    { model, atOnce: AT_ONCE, stopReason, elapsedMs: Date.now() - startedAt, startedAt: new Date(startedAt).toISOString(), rounds: roundSummaries, calls: results },
    null,
    2,
  ),
);
console.log(JSON.stringify({ stopReason, calls: results.length, file }));
process.exit(0);
