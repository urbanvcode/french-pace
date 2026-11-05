// Chunk 6.0: usage and errors report, per feature. It reads the study app's saved AI
// requests (read only) as the "before", and this checkout's gateway telemetry as "now".
// It never calls an AI provider and never writes to a database. Output: aggregates only
// (no prompt or reply text), under data/eval-reports/. See docs/overhaul/PLAN.md, 6.0.
//
//   npm run report:usage -- --before E:/Generation/french-prep/prisma/dev.db
//   npm run report:usage -- --before <db> --until 2026-11-05T09:56:28.440Z   (the audit's snapshot)
//   npm run report:usage -- --profile default --export-profile data/telemetry/default.jsonl
import fs from "node:fs";
import path from "node:path";
import { assembleSide, renderSide } from "../src/lib/ai/usage-report-render.ts";
import { filterTelemetryFile, readQueueDatabase, readTelemetry } from "../src/lib/ai/usage-report-io.ts";
import { callFromBackgroundRow, normaliseRequest } from "../src/lib/ai/usage-report.ts";
import { generationTelemetryFile } from "../src/lib/ai/telemetry.ts";

const args = process.argv.slice(2).filter((x) => x !== "--");
const flag = (name: string) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? (args[at + 1] ?? "") : undefined;
};
const has = (name: string) => args.includes(`--${name}`);
if (has("help")) {
  console.log(
    "Options: --before <study db> [--until <ISO time>] [--since <ISO time>]  --now-db <db>  --telemetry <file>  --profile <id>  --out <dir>  --label <suffix>  --no-write\n" +
      "         --export-profile <file> | --delete-profile  (with --profile; works on the telemetry log)",
  );
  process.exit(0);
}
const time = (value: string | undefined) => {
  if (!value) return undefined;
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new Error(`Not a time: ${value}`);
  return ms;
};

const telemetryFile = flag("telemetry") ?? generationTelemetryFile();
const files = [`${telemetryFile}.1`, telemetryFile];
const profile = flag("profile");

// Per-profile export or deletion of the call log.
if (has("export-profile") || has("delete-profile")) {
  if (!profile) throw new Error("Give --profile <id> with --export-profile or --delete-profile.");
  const result = filterTelemetryFile(telemetryFile, profile, has("delete-profile") ? "delete" : "export");
  if (has("delete-profile")) {
    filterTelemetryFile(`${telemetryFile}.1`, profile, "delete");
    console.log(`Removed ${result.removed} call lines of profile "${profile}" from ${telemetryFile} (and its rotated copy).`);
  } else {
    const out = flag("export-profile") || `profile-${profile}.jsonl`;
    fs.writeFileSync(out, result.exported.map((l) => `${l}\n`).join(""));
    console.log(`Wrote ${result.exported.length} call lines of profile "${profile}" to ${out}.`);
  }
  process.exit(0);
}

const sides = [];
const beforeFile = flag("before");
if (beforeFile) {
  const until = time(flag("until"));
  const source = readQueueDatabase(beforeFile, { until, since: time(flag("since")) });
  sides.push({
    key: "before",
    side: {
      title: "Before: the study app's saved requests",
      note: `Imported read only from the study app's database${until ? ` up to ${new Date(until).toISOString()}` : ""}. ${source.rows.length} saved requests and ${source.savedReplies} saved replies. No retry history exists in rows saved before 5.6, so failures are undercounted: a retry deleted the error, and « Effacer » overwrote the status. Whether a background run finally worked was never saved.`,
      rows: source.rows,
      calls: source.calls,
      learnerJobs: source.learnerJobs,
      savedReplies: source.savedReplies,
    },
    compare: true,
  });
}

const telemetry = readTelemetry(files, { profile });
let nowRows: ReturnType<typeof normaliseRequest>[] = [];
let nowCalls = telemetry.calls;
let nowLearner: ReturnType<typeof readQueueDatabase>["learnerJobs"] = [];
const nowDb = flag("now-db");
if (nowDb) {
  const source = readQueueDatabase(nowDb, { since: time(flag("since")) });
  nowRows = source.rows;
  nowLearner = source.learnerJobs;
  // Rows of the old shape stand in for calls only where telemetry has none.
  if (!telemetry.calls.length) nowCalls = source.calls;
}
void callFromBackgroundRow;
sides.push({
  key: "now",
  side: {
    title: "Now: this checkout's gateway telemetry",
    note: `${telemetryFile} and its rotated copy${profile ? `, profile "${profile}" only` : ""}${nowDb ? `; queue rows from ${nowDb}` : ""}. The log is capped at 5 MB per file and keeps one rotated copy, so older calls drop out of it; each run of this report saves its aggregates, which is where longer history lives.`,
    rows: nowRows,
    calls: nowCalls,
    learnerJobs: nowLearner,
    telemetry: { lines: telemetry.lines, skipped: telemetry.skipped },
  },
  compare: false,
});

const generatedAt = new Date().toISOString();
const built = sides.map(({ key, side, compare }) => ({ key, report: assembleSide(side), compare }));
const markdown = [
  "# Usage and errors report",
  "",
  `Generated ${generatedAt}. Aggregates only: no prompt, reply or learner text. Profile column: telemetry carries a profile ID (always \`default\` for now); queue rows have none, so they are treated as the default profile.`,
  "",
  ...built.map(({ report, compare }) => renderSide(report, { compare })),
].join("\n");
const json = { generatedAt, profile: profile ?? null, ...Object.fromEntries(built.map(({ key, report }) => [key, report])) };

if (has("no-write")) {
  console.log(markdown);
} else {
  const dir = path.resolve(flag("out") ?? process.env.FRENCHPREP_EVAL_REPORT_DIR ?? "data/eval-reports");
  fs.mkdirSync(dir, { recursive: true });
  const stem = path.join(dir, `usage-report-${generatedAt.slice(0, 10)}${flag("label") ? `-${flag("label")}` : ""}`);
  fs.writeFileSync(`${stem}.md`, `${markdown}\n`);
  fs.writeFileSync(`${stem}.json`, `${JSON.stringify(json, null, 1)}\n`);
  console.log(`Wrote ${stem}.md and ${stem}.json`);
  for (const { key, report } of built)
    console.log(`${key}: ${report.requests} requests, ${report.errorsSaved} failed, ${report.callFeatures.reduce((a, c) => a + c.calls, 0)} calls`);
}
