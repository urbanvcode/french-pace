// One small real Codex call on gpt-6-luna through the app's own gateway (chunk 5.6).
// It spends a little quota, so it needs FRENCHPREP_LIVE_EVAL=1, makes exactly one call with no
// retry, and refuses any model or provider other than Luna on Codex. No audio, no Gemini.
// Run with: FRENCHPREP_LIVE_EVAL=1 node --import tsx scripts/luna-smoke.mts
import { readFileSync } from "node:fs";
import { generate } from "../src/lib/ai/client";
import { codexModelFor, codexReasoningFor } from "../src/lib/ai/generation-policy";
import { onGenerationCall, type GenerationCallRecord } from "../src/lib/ai/telemetry";
import { dataPath } from "../src/lib/runtime-paths";

const PROVIDER = "codex-cli" as const;
const MODEL = "gpt-6-luna";
const FEATURE = "connection-test" as const;

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("This spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it.");
  process.exit(2);
}
const model = codexModelFor("general");
if (model !== MODEL) {
  console.error(`Refusing: Codex is set to "${model}", not ${MODEL}.`);
  process.exit(2);
}
// For this one call only: the flag is read per call, and this process exits right after.
process.env.FRENCHPREP_BLOCK_AI = "0";

const records: GenerationCallRecord[] = [];
onGenerationCall((record) => records.push(record));
const started = Date.now();
try {
  const reply = await generate(PROVIDER, "Réponds uniquement par le mot : prêt", {
    feature: FEATURE,
    json: false,
  });
  console.log(JSON.stringify({ ok: true, ms: Date.now() - started, model, reasoning: codexReasoningFor("general"), reply }));
} catch (error) {
  console.log(JSON.stringify({ ok: false, ms: Date.now() - started, error: error instanceof Error ? error.message : String(error) }));
}
console.log("telemetry (in process):", JSON.stringify(records));
try {
  const lines = readFileSync(dataPath("telemetry", "generation-calls.jsonl"), "utf8").trim().split("\n");
  console.log("telemetry (file, last line):", lines.at(-1));
} catch (error) {
  console.log("telemetry file not readable:", error instanceof Error ? error.message : error);
}
process.exit(0);
