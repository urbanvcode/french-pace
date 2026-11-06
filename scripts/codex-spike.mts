// Measures the Codex CLI directly: reasoning levels, process overhead, --output-schema,
// JSONL events and parallel processes. It spends quota, so it needs FRENCHPREP_LIVE_EVAL=1.
// Run with: node --import tsx scripts/codex-spike.mts [--only startup,reasoning,schema,parallel]
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { cliArgs, cliEntrypoint, codexModelFor } from "../src/lib/ai/local-cli";
import { codexAnswer } from "./codex-answer";
import type { CodexReasoning } from "../src/lib/ai/generation-policy";
import { parseGeneratedJson } from "../src/lib/ai/validated-json";
import {
  activityExerciseSchema,
  activityGenerationPrompt,
  validateActivityExercise,
  validateNewReadingQuiz,
} from "../src/lib/schedule/activity-content";
import { onDemandActivity } from "../src/lib/schedule/on-demand";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("This spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it.");
  process.exit(2);
}
const onlyIndex = process.argv.indexOf("--only");
const only = onlyIndex > 0 ? process.argv[onlyIndex + 1].split(",") : null;
const enabled = (name: string) => !only || only.includes(name);

const entry = cliEntrypoint("codex-cli");
if (!entry) throw new Error("Codex CLI not found.");
const model = codexModelFor();

type Run = {
  label: string;
  reasoning: CodexReasoning;
  ok: boolean;
  totalMs: number;
  firstEventMs: number | null;
  turnStartedMs: number | null;
  firstOutputEventMs: number | null;
  eventTypes: Record<string, number>;
  usage: unknown;
  outputChars: number;
  valid: string;
  error?: string;
};

/** The app's exact arguments, with an optional schema. Reads stdout line by line. */
function runCodex(
  label: string,
  prompt: string,
  reasoning: CodexReasoning,
  options: { schema?: unknown; check?: (text: string) => string } = {},
) {
  return new Promise<Run>((resolve) => {
    const work = mkdtempSync(path.join(tmpdir(), "frenchprep-spike-"));
    const args = cliArgs("codex-cli", model, reasoning);
    if (options.schema) {
      const file = path.join(work, "schema.json");
      writeFileSync(file, JSON.stringify(options.schema));
      args.splice(args.indexOf("--json"), 0, "--output-schema", file);
    }
    const env = { ...process.env };
    for (const key of ["OPENAI_API_KEY", "CODEX_API_KEY"]) delete env[key];
    const started = Date.now();
    const child = spawn(entry!, args, { cwd: work, env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let buffer = "";
    let firstEventMs: number | null = null;
    let turnStartedMs: number | null = null;
    let firstOutputEventMs: number | null = null;
    let usage: unknown = null;
    const eventTypes: Record<string, number> = {};
    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      stdout += text;
      buffer += text;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines.filter(Boolean)) {
        firstEventMs ??= Date.now() - started;
        try {
          const event = JSON.parse(line);
          const type = String(event.type);
          eventTypes[type] = (eventTypes[type] ?? 0) + 1;
          if (type === "turn.started") turnStartedMs ??= Date.now() - started;
          if (/^item\./.test(type)) firstOutputEventMs ??= Date.now() - started;
          if (event.usage) usage = event.usage;
        } catch {}
      }
    });
    child.stderr.on("data", () => {});
    const finish = (error?: string) => {
      let text = "";
      let parsedError = error;
      if (!parsedError)
        try {
          text = codexAnswer(stdout);
        } catch (failure) {
          parsedError = failure instanceof Error ? failure.message : "No answer";
        }
      let valid = "not checked";
      if (text && options.check)
        try {
          valid = options.check(text);
        } catch (failure) {
          valid = `INVALID: ${failure instanceof Error ? failure.message.slice(0, 240) : "unknown"}`;
        }
      rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      const run: Run = {
        label,
        reasoning,
        ok: !parsedError,
        totalMs: Date.now() - started,
        firstEventMs,
        turnStartedMs,
        firstOutputEventMs,
        eventTypes,
        usage,
        outputChars: text.length,
        valid,
        ...(parsedError ? { error: parsedError.slice(0, 300) } : {}),
      };
      console.log(`${label}: ${run.ok ? "ok" : `FAILED (${run.error})`} ${(run.totalMs / 1000).toFixed(1)}s, ${run.outputChars} chars, ${run.valid}`);
      resolve(run);
    };
    child.on("error", () => finish("Could not launch Codex"));
    child.on("close", () => finish());
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);
  });
}

const activity = onDemandActivity({
  requestId: "00000000-0000-4000-8000-000000000001",
  dateKey: "2026-11-04",
  skill: "reading",
  format: "reading",
  listeningPresentation: "dialogue",
  listeningType: "details",
  listeningQuestionMode: "mcq",
  level: "B1",
  topic: "Le télétravail dans une petite entreprise",
  readingPassageCount: 1,
  speakingExam: "tcf",
  speakingTask: "task1",
  writingExam: "tcf",
  writingTask: "task1",
  minutes: 20,
});
const readingPrompt = activityGenerationPrompt(activity, [], "spike");
const checkReading = (text: string) => {
  validateNewReadingQuiz(validateActivityExercise(parseGeneratedJson(text)), 1);
  return "valid exercise";
};
const smallPrompt = `Écris un texte français de niveau B1 d’environ 80 mots sur une bibliothèque de quartier, puis trois QCM à quatre options. Retourne uniquement un objet JSON : {"text":"...","questions":[{"question":"...","options":["...","...","...","..."],"correctIndex":0}]}`;
const checkSmall = (text: string) => {
  z.object({ text: z.string(), questions: z.array(z.object({ options: z.array(z.string()).length(4), correctIndex: z.number() })).length(3) }).parse(parseGeneratedJson(text));
  return "valid";
};

const results: Record<string, unknown> = {
  model,
  promptChars: { reading: readingPrompt.length, small: smallPrompt.length },
};

if (enabled("startup")) {
  const runs: Run[] = [];
  for (const index of [1, 2])
    runs.push(await runCodex(`startup ${index}`, 'Réponds uniquement avec ce JSON : {"ok":true}', "low"));
  results.startup = runs;
}

if (enabled("reasoning")) {
  const runs: Run[] = [];
  for (const repeat of [1, 2])
    for (const reasoning of ["low", "medium", "high"] as const)
      runs.push(await runCodex(`reading ${reasoning} ${repeat}`, readingPrompt, reasoning, { check: checkReading }));
  results.reasoning = runs;
}

if (enabled("schema")) {
  const strict = {
    type: "object",
    additionalProperties: false,
    required: ["supported", "issues"],
    properties: { supported: { type: "boolean" }, issues: { type: "array", items: { type: "string" } } },
  };
  const appSchema = z.toJSONSchema(activityExerciseSchema, { unrepresentable: "any" });
  const readingVariant = z.toJSONSchema(
    activityExerciseSchema.options.find((option) => option.shape.format.value === "reading")!,
    { unrepresentable: "any" },
  );
  results.schema = [
    await runCodex("schema small strict", "Le texte « Il pleut » dit-il qu’il pleut ? Réponds avec le schéma.", "low", {
      schema: strict,
      check: (text) => {
        const value = parseGeneratedJson(text) as { supported?: unknown };
        return typeof value.supported === "boolean" ? "matches schema" : "does not match";
      },
    }),
    await runCodex("schema real reading", readingPrompt, "medium", { schema: readingVariant, check: checkReading }),
    await runCodex("schema real full union", readingPrompt, "medium", { schema: appSchema, check: checkReading }),
  ];
}

if (enabled("parallel")) {
  const rounds: unknown[] = [];
  for (const count of [1, 2, 3, 4]) {
    const started = Date.now();
    const runs = await Promise.all(
      Array.from({ length: count }, (_, index) =>
        runCodex(`parallel ${count}.${index + 1}`, smallPrompt, "medium", { check: checkSmall }),
      ),
    );
    rounds.push({ count, wallMs: Date.now() - started, runs });
  }
  results.parallel = rounds;
}

const directory = path.resolve("data/eval-reports");
mkdirSync(directory, { recursive: true });
const file = path.join(directory, `codex-spike-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify(results, null, 2));
console.log(`Saved ${file}`);
process.exit(0);
