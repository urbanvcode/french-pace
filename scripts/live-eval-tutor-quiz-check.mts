// Chunk T.3c live run. Started by scripts/live-eval-tutor-quiz-check.mjs, which prepares the database.
//   --set tune | holdout | wild   --parallel 3
import { writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import { fresh, holdout, mixed, realFault, tune, wild, type Pair, type Quiz } from "./live-eval-tutor-quiz-check.data.mts";

isolatedTestEnvironment();
if (process.env.FRENCHPREP_LIVE_EVAL !== "1") throw new Error("FRENCHPREP_LIVE_EVAL=1 is required.");
const args = process.argv.slice(2);
const option = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const set = option("--set") ?? "tune";
const noExtra = args.includes("--no-extra");
const parallel = Number(option("--parallel") ?? 3);
const out = process.env.FRENCHPREP_EVAL_OUT!;

const [{ generate, codexModelFor }, { checkReplyQuizzes, readQuizCheck }, { runTutorTurn }, config, { parseGeneratedJson }] = await Promise.all([
  import("../src/lib/ai/client"),
  import("../src/lib/tutor/quiz-check"),
  import("../src/lib/server/tutor-turn"),
  import("../src/lib/generation/config"),
  import("../src/lib/ai/parse-generated-json"),
]);
const provider = "codex-cli" as const;
const model = String(typeof codexModelFor === "function" ? codexModelFor("assessment") : config.PROVIDER_DEFAULTS["codex-cli"].base.model);
if (!/luna/iu.test(model)) throw new Error(`Luna only; this run would use ${model}.`);

const check = (prompt: string) => generate(provider, prompt, { feature: "tutor-quiz-check", json: true, task: "assessment" });
type Reply = { id: string; expected: ("clean" | "fault")[]; kind: string[]; quizzes: Quiz[]; out: unknown; stats: unknown; ms: number; verdicts: string[]; raw: string; error?: string };

async function runReply(id: string, quizzes: Quiz[], expected: Reply["expected"], kind: string[]): Promise<Reply> {
  const started = Date.now();
  let raw = "";
  try {
    const { parts, stats } = await checkReplyQuizzes(quizzes, async (prompt) => (raw = await check(prompt)), "B1");
    // What the code decided, guards included, not only what the model said.
    let verdicts = quizzes.map(() => "unchecked");
    try {
      verdicts = readQuizCheck(parseGeneratedJson(raw), quizzes).map((outcome) => outcome.verdict);
    } catch {}
    return { id, expected, kind, quizzes, out: parts, stats, ms: Date.now() - started, verdicts, raw };
  } catch (error) {
    return { id, expected, kind, quizzes, out: [], stats: null, ms: Date.now() - started, verdicts: quizzes.map(() => "error"), raw, error: String(error) };
  }
}

async function pool<T, R>(items: T[], run: (item: T) => Promise<R>) {
  const results: R[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: parallel }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await run(items[index]!);
        console.log(`${index + 1}/${items.length}`);
      }
    }),
  );
  return results;
}
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

if (set === "wild") {
  const started = Date.now();
  const rows = await pool(wild, async (item) => {
    const captured: { purpose: string; ms: number; raw: string; prompt: string }[] = [];
    try {
      const reply = await runTutorTurn(
        { provider, form: "full", level: item.level, frenchOnly: true, turnId: crypto.randomUUID(), text: item.text, exclude: [] } as never,
        async (prompt, _input, purpose = "reply") => {
          const at = Date.now();
          const raw = await generate(provider, prompt, purpose === "check" ? { feature: "tutor-quiz-check", json: true, task: "assessment" } : { feature: "tutor", json: true, task: "tutor" });
          captured.push({ purpose, ms: Date.now() - at, raw, prompt: purpose === "check" ? prompt.slice(prompt.indexOf("<donnees>")) : "" });
          return raw;
        },
      );
      return { ...item, reply: { stats: reply.stats, parts: reply.tutor.parts }, captured };
    } catch (error) {
      return { ...item, error: String(error), captured };
    }
  });
  const replies = rows.flatMap((row) => row.captured.filter((call) => call.purpose === "reply").map((call) => call.ms));
  const checks = rows.flatMap((row) => row.captured.filter((call) => call.purpose === "check").map((call) => call.ms));
  const summary = { set, model, replies: rows.length, withCheck: checks.length, medianReply: median(replies), medianCheck: median(checks), slowestCheck: Math.max(0, ...checks), wholeMs: Date.now() - started, failures: rows.filter((row) => "error" in row).length };
  writeFileSync(path.join(out, `report-wild-${Date.now()}.json`), JSON.stringify({ summary, rows }, null, 1));
  console.log(JSON.stringify(summary, null, 1));
} else {
  const pairs: Pair[] = set === "holdout" ? holdout : set === "fresh" ? fresh : tune;
  const byId = new Map(pairs.map((pair) => [pair.id, pair]));
  const work: { id: string; quizzes: Quiz[]; expected: Reply["expected"]; kind: string[] }[] = [
    ...pairs.map((pair) => ({ id: `${pair.id}-clean`, quizzes: [pair.clean], expected: ["clean"] as Reply["expected"], kind: [pair.kind] })),
    ...pairs.map((pair) => ({ id: `${pair.id}-fault`, quizzes: [pair.fault], expected: ["fault"] as Reply["expected"], kind: [pair.kind] })),
    ...Array.from({ length: set === "tune" ? 3 : 10 }, (_, index) => ({ id: `real-${index + 1}`, quizzes: [realFault], expected: ["fault"] as Reply["expected"], kind: ["exemple réel"] })),
    ...(set === "holdout" && !noExtra
      ? mixed.map(([fault, clean]) => ({
          id: `mixed-${fault}-${clean}`,
          quizzes: [byId.get(fault)!.fault, byId.get(clean)!.clean],
          expected: ["fault", "clean"] as Reply["expected"],
          kind: [byId.get(fault)!.kind, byId.get(clean)!.kind],
        }))
      : []),
  ];
  // Shuffled, so a slow spell on the connection doesn't all fall on one group.
  work.sort((a, b) => (a.id.split("").reverse().join("") < b.id.split("").reverse().join("") ? -1 : 1));
  const started = Date.now();
  const rows = await pool(work, (item) => runReply(item.id, item.quizzes, item.expected, item.kind));
  const verdicts = rows.flatMap((row) => row.expected.map((expected, index) => ({ id: row.id, expected, verdict: row.verdicts[index]!, kind: row.kind[index]!, mixed: row.quizzes.length > 1, real: row.id.startsWith("real") })));
  const count = (list: typeof verdicts, test: (item: (typeof verdicts)[number]) => boolean) => list.filter(test).length;
  const single = verdicts.filter((item) => !item.mixed && !item.real);
  const faults = single.filter((item) => item.expected === "fault");
  const cleans = single.filter((item) => item.expected === "clean");
  const passed = (item: { verdict: string }) => item.verdict === "ok";
  const byKind: Record<string, string> = {};
  for (const kind of new Set(faults.map((item) => item.kind))) {
    const list = faults.filter((item) => item.kind === kind);
    byKind[kind] = `${count(list, (item) => !passed(item))}/${list.length}`;
  }
  const mixedFaults = verdicts.filter((item) => item.mixed && item.expected === "fault");
  const mixedCleans = verdicts.filter((item) => item.mixed && item.expected === "clean");
  const real = verdicts.filter((item) => item.real);
  const times = rows.map((row) => row.ms);
  const summary = {
    set,
    model,
    faultsCaught: `${count(faults, (item) => !passed(item))}/${faults.length}`,
    cleanBlocked: `${count(cleans, (item) => !passed(item))}/${cleans.length}`,
    realCaught: `${count(real, (item) => !passed(item))}/${real.length}`,
    mixedFaultsCaught: `${count(mixedFaults, (item) => !passed(item))}/${mixedFaults.length}`,
    mixedCleanBlocked: `${count(mixedCleans, (item) => !passed(item))}/${mixedCleans.length}`,
    byKind,
    missed: faults.filter(passed).map((item) => `${item.id} (${item.kind})`),
    wronglyBlocked: cleans.filter((item) => !passed(item)).map((item) => `${item.id} ${item.verdict}`),
    checkFailures: rows.filter((row) => (row.stats as { failed?: boolean } | null)?.failed || row.error).map((row) => row.id),
    calls: rows.length,
    medianMs: median(times),
    slowestMs: Math.max(...times),
    wholeMs: Date.now() - started,
  };
  writeFileSync(path.join(out, `report-${set}-${Date.now()}.json`), JSON.stringify({ summary, rows }, null, 1));
  console.log(JSON.stringify(summary, null, 1));
}
process.exit(0);
