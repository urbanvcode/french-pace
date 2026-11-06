// The part of probe-sources.mjs that runs. One row per link: { id, kind, url }.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const option = (name: string, fallback = "") => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const only = new Set(option("--only").split(",").filter(Boolean));
const out = option("--out");
if (!out) throw new Error("--out is required.");
mkdirSync(out, { recursive: true });
const rows = (JSON.parse(readFileSync(option("--urls"), "utf8")) as { id: string; kind: "rfi" | "youtube" | "article"; url: string }[]).filter((row) => !only.size || only.has(row.id));
const { resolveSource } = await import("../src/lib/ingestion/sources");
const { learnerSourceMessage } = await import("../src/lib/lesson-build-view");

for (const row of rows) {
  const startedAt = Date.now();
  let result: Record<string, unknown>;
  try {
    const source = await resolveSource({ kind: row.kind, url: row.url } as never);
    result = {
      ok: true,
      title: source.title,
      words: source.text.split(/\s+/).filter(Boolean).length,
      chars: source.text.length,
      segments: source.segments.length,
      timingSource: source.timingSource,
      durationSeconds: source.durationSeconds,
      audio: source.audio,
      warnings: source.warnings,
      text: source.text,
      segmentList: source.segments,
    };
  } catch (error) {
    result = { ok: false, error: error instanceof Error ? error.message : String(error), learnerMessage: learnerSourceMessage(error) };
  }
  const ms = Date.now() - startedAt;
  writeFileSync(path.join(out, `${row.id}.json`), JSON.stringify({ ...row, ms, ...result }, null, 1));
  console.log(`${row.id} ${row.kind}: ${result.ok ? `ok ${result.words}w ${result.segments} segments, ${result.timingSource}, audio ${result.audio ? "yes" : "no"}, ${((result.warnings as string[]) ?? []).length} warnings` : `FAILED ${result.error} -> learner: ${result.learnerMessage}`} (${(ms / 1000).toFixed(1)} s)`);
}
process.exit(0);
